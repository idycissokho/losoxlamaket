"""Appel au modèle de vision Gemini (clé uniquement côté serveur, CLAUDE.md §9)."""

import base64
import json
import logging

from .. import config
from ..errors import ApiError
from ..logic.prompt import RESPONSE_SCHEMA

log = logging.getLogger("piecevite.gemini")


def call_gemini(image_b64: str, mime: str, prompt: str) -> dict:
    from google import genai
    from google.genai import errors as genai_errors
    from google.genai import types

    client = genai.Client(api_key=config.GEMINI_API_KEY)
    try:
        res = client.models.generate_content(
            model=config.GEMINI_MODEL,
            contents=[types.Part.from_bytes(data=base64.b64decode(image_b64), mime_type=mime), prompt],
            config=types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=RESPONSE_SCHEMA, temperature=0.2),
        )
        return json.loads(res.text or "{}")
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
