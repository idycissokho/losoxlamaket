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

_FLASH = re.compile(r"^(?:models/)?gemini-(\d+)(?:\.(\d+))?-flash(-lite)?$")
# Modèles à essayer, dans l'ordre (mémorisé : on reprend au dernier qui a répondu).
_chain: list[str] | None = None
MAX_MODELS = 4
# Un essai par modèle (la bibliothèque en ferait 5 avec des attentes croissantes : plus de 2 min en tout) ;
# l'appli abandonne au bout de 50 s, le serveur s'arrête avant.
CALL_TIMEOUT_MS = 15_000
BUDGET_S = 40


def rank_flash_models(names: list[str]) -> list[str]:
    """Modèles Flash stables (ni preview, ni live/audio/image), du plus récent au plus ancien ;
    les « lite » (plus légers, plus souvent libres sur l'offre gratuite) viennent en renfort après."""
    full: list[tuple[int, int, str]] = []
    lite: list[tuple[int, int, str]] = []
    for raw in names:
        m = _FLASH.match(raw)
        if m:
            (lite if m[3] else full).append((int(m[1]), int(m[2] or 0), raw.removeprefix("models/")))
    full.sort(reverse=True)
    lite.sort(reverse=True)
    return [x[2] for x in full[:2]] + [x[2] for x in lite[:2]] + [x[2] for x in full[2:]]


def pick_flash_model(names: list[str]) -> str | None:
    """Le plus récent « gemini-X.Y-flash » stable."""
    return next((n for n in rank_flash_models(names) if not n.endswith("-lite")), None)


def _model_chain(client) -> list[str]:
    """GEMINI_MODEL (si fourni) puis les meilleurs Flash disponibles pour la clé."""
    global _chain
    if _chain:
        return _chain
    try:
        names = [m.name for m in client.models.list() if "generateContent" in (getattr(m, "supported_actions", None) or ["generateContent"])]
    except Exception:
        log.exception("[identify] liste des modèles indisponible")
        names = []
    ranked = rank_flash_models(names)
    if config.GEMINI_MODEL and config.GEMINI_MODEL != "auto":
        ranked = [config.GEMINI_MODEL] + [n for n in ranked if n != config.GEMINI_MODEL]
    if not ranked:
        raise ApiError("unavailable", "Aucun modèle de vision disponible.")
    log.info("[identify] modèles Gemini : %s", ", ".join(ranked[:MAX_MODELS]))
    _chain = ranked
    return ranked


def current_model() -> str:
    return _chain[0] if _chain else config.GEMINI_MODEL


def call_gemini(image_b64: str, mime: str, prompt: str) -> dict:
    """Essaie chaque modèle de la liste : un modèle surchargé (503), limité (429) ou retiré (404) passe la main au suivant."""
    global _chain
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    client = genai.Client(
        api_key=config.GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=CALL_TIMEOUT_MS, retry_options=types.HttpRetryOptions(attempts=1)),
    )
    started = time.monotonic()
    gen_config = types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=RESPONSE_SCHEMA, temperature=0.2)
    contents = [types.Part.from_bytes(data=base64.b64decode(image_b64), mime_type=mime), prompt]
    chain = _model_chain(client)
    last: genai_errors.APIError | None = None
    timed_out = False
    for i, model in enumerate(chain[:MAX_MODELS]):
        if i > 0 and time.monotonic() - started > BUDGET_S - CALL_TIMEOUT_MS / 1000:
            break  # plus le temps d'un essai complet : mieux vaut dire « réessayez » tout de suite
        try:
            res = client.models.generate_content(model=model, contents=contents, config=gen_config)
            if i > 0:  # le suivant a répondu : on commence par lui la prochaine fois
                _chain = [model] + [n for n in chain if n != model]
            return json.loads(res.text or "{}")
        except genai_errors.APIError as e:
            last = e
            if e.code not in (404, 429, 500, 503, 504):
                break
            log.warning("[identify] %s : Gemini %s %s, modèle suivant", model, e.code, e.status)
            if e.code == 404:
                _chain = None
            time.sleep(0.6)
        except (ValueError, TypeError) as e:
            log.exception("[identify] %s : réponse illisible", model)
            raise ApiError("unavailable", f"Analyse impossible, réessayez. ({type(e).__name__})") from e
        except Exception as e:  # noqa: BLE001  délai dépassé, connexion coupée (réseau de la bibliothèque Google) : modèle suivant
            log.warning("[identify] %s : %s, modèle suivant", model, type(e).__name__)
            timed_out = True
    # Code et statut Google seulement (ex. « 503 UNAVAILABLE ») : jamais la clé, utile pour diagnostiquer.
    code = f"{last.code} {last.status}" if last else ("délai" if timed_out else "?")
    log.error("[identify] Gemini indisponible (%s)", code)
    raise ApiError("unavailable", f"Analyse impossible, réessayez. ({code})")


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
        "guess": {"brand": "Apple", "name": "iPhone XR", "year": 2018, "confidence": 0.72},
        "facts": [
            {"label": "Écran", "value": "6,1 pouces LCD"},
            {"label": "Batterie", "value": "2 942 mAh"},
            {"label": "Puce", "value": "A12 Bionic"},
            {"label": "Charge", "value": "Lightning"},
        ],
    }
