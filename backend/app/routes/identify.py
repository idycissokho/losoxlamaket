"""identifyPhone : photo → 2-3 modèles probables (CLAUDE.md §9). Accessible sans compte."""

import re

from fastapi import Request
from google.cloud import firestore

from .. import config
from ..auth import client_ip, optional_uid
from ..errors import ApiError
from ..firebase import SERVER_TIMESTAMP, db, log
from ..logic.normalize import normalize_result, parse_image
from ..logic.prompt import build_prompt
from ..services.catalog import load_catalog
from ..services.gemini import call_gemini, current_model, mock_response
from ..services.rate_limit import enforce_rate_limit
from . import callable_


@callable_("identifyPhone")
def identify_phone(request: Request, data: dict) -> dict:
    image = parse_image(data)
    if not image:
        raise ApiError("invalid-argument", "Image manquante ou trop lourde (≤ 150 Ko).")
    uid = optional_uid(request)
    if uid:
        enforce_rate_limit("identify", uid, 60, 3_600_000)
    else:
        enforce_rate_limit("identify-ip", client_ip(request), 15, 3_600_000)

    catalog = load_catalog()
    models, parts = catalog["models"], catalog["parts"]
    if not models:
        raise ApiError("failed-precondition", "Catalogue vide.")

    mock = False
    if config.GEMINI_API_KEY:
        raw = call_gemini(image[0], image[1], build_prompt(list(models.values()), sorted(parts)))
    elif config.USE_EMULATORS:
        log.warning("[identify] GEMINI_API_KEY absente : réponse factice (développement).")
        raw, mock = mock_response(list(models.keys())), True
    else:
        raise ApiError("unavailable", "Service indisponible.")

    result = normalize_result(raw, models, parts)
    ref = db.collection("identifications").document()
    ref.set(
        {
            "uid": uid,
            "candidates": [{"modelId": c["modelId"], "confidence": c["confidence"]} for c in result["candidates"]],
            "part": result["part"],
            "unknown": result["unknown"],
            "model": "mock" if mock else current_model(),
            "chosenModelId": None,
            "createdAt": SERVER_TIMESTAMP,
        }
    )
    return {**result, "identificationId": ref.id, **({"mock": True} if mock else {})}


@callable_("confirmIdentification")
def confirm_identification(request: Request, data: dict) -> dict:
    """Le réparateur confirme (ou corrige) le modèle : journalisé pour mesurer la précision."""
    ident_id, model_id = data.get("identificationId"), data.get("modelId")
    if not isinstance(ident_id, str) or not re.fullmatch(r"[A-Za-z0-9]{10,40}", ident_id):
        raise ApiError("invalid-argument", "identificationId invalide.")
    if model_id is not None and not isinstance(model_id, str):
        raise ApiError("invalid-argument", "modelId invalide.")
    if isinstance(model_id, str) and model_id not in load_catalog()["models"]:
        raise ApiError("invalid-argument", "Modèle inconnu.")
    uid = optional_uid(request)
    ref = db.document(f"identifications/{ident_id}")

    @firestore.transactional
    def run(tx):
        snap = ref.get(transaction=tx)
        if not snap.exists:
            raise ApiError("not-found", "Identification introuvable.")
        d = snap.to_dict()
        if d.get("uid") and d["uid"] != uid:
            raise ApiError("permission-denied", "Non autorisé.")
        if d.get("chosenModelId") is not None:
            raise ApiError("already-exists", "Déjà confirmé.")
        top = (d.get("candidates") or [{}])[0].get("modelId")
        tx.update(ref, {"chosenModelId": model_id or "other", "correct": model_id is not None and model_id == top, "confirmedAt": SERVER_TIMESTAMP})

    run(db.transaction())
    return {"ok": True}
