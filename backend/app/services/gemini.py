"""Appel au modèle de vision Gemini (clé uniquement côté serveur, CLAUDE.md §9)."""

import base64
import json
import logging
import re
import time

from .. import config
from ..errors import ApiError
from ..logic.prompt import RESPONSE_SCHEMA

log = logging.getLogger("piecevite.gemini")

_FLASH = re.compile(r"^(?:models/)?gemini-(\d+)(?:\.(\d+))?-flash$")
_resolved: str | None = None
RETRIES = 2


def pick_flash_model(names: list[str]) -> str | None:
    """Le plus récent « gemini-X.Y-flash » stable (ni lite, ni preview, ni live/audio/image)."""
    best: tuple[int, int, str] | None = None
    for raw in names:
        m = _FLASH.match(raw)
        if m:
            cand = (int(m[1]), int(m[2] or 0), raw.removeprefix("models/"))
            best = max(best, cand) if best else cand
    return best[2] if best else None


def _resolve_model(client, force: bool = False) -> str:
    """GEMINI_MODEL si fourni, sinon (ou s'il a disparu) le meilleur modèle Flash disponible pour la clé."""
    global _resolved
    if _resolved and not force:
        return _resolved
    if config.GEMINI_MODEL and config.GEMINI_MODEL != "auto" and not force:
        _resolved = config.GEMINI_MODEL
        return _resolved
    names = [m.name for m in client.models.list() if "generateContent" in (getattr(m, "supported_actions", None) or ["generateContent"])]
    chosen = pick_flash_model(names)
    if not chosen:
        raise ApiError("unavailable", "Aucun modèle de vision disponible.")
    log.info("[identify] modèle Gemini choisi : %s", chosen)
    _resolved = chosen
    return chosen


def current_model() -> str:
    return _resolved or config.GEMINI_MODEL


def call_gemini(image_b64: str, mime: str, prompt: str) -> dict:
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    client = genai.Client(api_key=config.GEMINI_API_KEY)
    gen_config = types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=RESPONSE_SCHEMA, temperature=0.2)
    _lost = False
    contents = [types.Part.from_bytes(data=base64.b64decode(image_b64), mime_type=mime), prompt]
    try:
        for attempt in range(RETRIES + 1):
            try:
                res = client.models.generate_content(model=_resolve_model(client, force=attempt > 0 and _lost), contents=contents, config=gen_config)
                return json.loads(res.text or "{}")
            except genai_errors.APIError as e:
                retryable = e.code in (429, 500, 503, 504) or (e.code == 404 and attempt == 0)
                if not retryable or attempt == RETRIES:
                    raise
                # 404 : modèle retiré, on en cherche un autre. 503/429 : Google surchargé, on patiente un peu.
                _lost = e.code == 404
                log.warning("[identify] Gemini %s, nouvel essai %d", e.code, attempt + 1)
                if not _lost:
                    time.sleep(1.5 * (attempt + 1))
        raise AssertionError("unreachable")
    except genai_errors.APIError as e:
        # Code et statut Google seulement (ex. « 404 NOT_FOUND ») : jamais la clé, utile pour diagnostiquer.
        log.exception("[identify] Gemini %s %s", e.code, e.status)
        raise ApiError("unavailable", f"Analyse impossible, réessayez. ({e.code} {e.status})") from e
    except (ValueError, TypeError) as e:
        log.exception("[identify] Gemini réponse illisible")
        raise ApiError("unavailable", f"Analyse impossible, réessayez. ({type(e).__name__})") from e


def mock_response(ids: list[str]) -> dict:
    """Sans clé, en développement : réponse factice pour travailler l'écran."""

    def pick(needle: str) -> str:
        return next((i for i in ids if needle in i), ids[0])

    return {
        "candidates": [
            {"modelId": pick("iphone-xr"), "confidence": 0.72},
            {"modelId": pick("iphone-11"), "confidence": 0.21},
            {"modelId": pick("iphone-8"), "confidence": 0.05},
        ],
        "part": "back_glass",
        "clues": ["Un seul objectif en haut à gauche", "Bords en aluminium", "Pas de capteur au dos"],
    }
