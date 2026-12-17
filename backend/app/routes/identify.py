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
from ..services import quota
from ..services.catalog import load_catalog
from ..services.gemini import call_gemini, current_model, mock_response
from . import callable_

_DEVICE = re.compile(r"[A-Za-z0-9-]{16,64}")
LIMIT_MESSAGE = f"{config.IDENTIFY_PER_DAY} photos par jour. Revenez demain."


def _who(request: Request, data: dict) -> dict:
    """Qui est compté : le compte, sinon le téléphone (et l'IP en garde-fou). Les admins ne sont pas limités."""
    uid = optional_uid(request)
    if uid:
        role = (db.document(f"users/{uid}").get().to_dict() or {}).get("role")
        return {"uid": uid, "admin": role == "admin", "scope": "photo-user", "key": uid, "ip": None}
    device = data.get("deviceId")
    ip = client_ip(request)
    key = device if isinstance(device, str) and _DEVICE.fullmatch(device) else f"ip:{ip}"
    return {"uid": None, "admin": False, "scope": "photo-device", "key": key, "ip": ip}


def _remaining(who: dict) -> int | None:
    if who["admin"]:
        return None
    left = config.IDENTIFY_PER_DAY - quota.used(who["scope"], who["key"])
    if who["ip"]:
        left = min(left, config.IDENTIFY_PER_IP_PER_DAY - quota.used("photo-ip", who["ip"]))
    return max(0, left)


@callable_("identifyQuota")
def identify_quota(request: Request, data: dict) -> dict:
    """Photos qui restent aujourd'hui (null : illimité), pour l'afficher avant d'ouvrir l'appareil photo."""
    who = _who(request, data if isinstance(data, dict) else {})
    return {"remaining": _remaining(who), "perDay": config.IDENTIFY_PER_DAY}


@callable_("identifyPhone")
def identify_phone(request: Request, data: dict) -> dict:
    image = parse_image(data)
    if not image:
        raise ApiError("invalid-argument", "Image manquante ou trop lourde (≤ 150 Ko).")
    who = _who(request, data)
    uid = who["uid"]
    if _remaining(who) == 0:
        raise ApiError("resource-exhausted", LIMIT_MESSAGE)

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
    # Seule une analyse réussie compte (Google indisponible : la photo n'est pas perdue pour l'utilisateur).
    if not who["admin"]:
        quota.consume(who["scope"], who["key"])
        if who["ip"]:
            quota.consume("photo-ip", who["ip"])
    ref = db.collection("identifications").document()
    ref.set(
        {
            "uid": uid,
            "candidates": [{"modelId": c["modelId"], "confidence": c["confidence"]} for c in result["candidates"]],
            "part": result["part"],
            "unknown": result["unknown"],
            "guess": result["guess"],
            "model": "mock" if mock else current_model(),
            "chosenModelId": None,
            "createdAt": SERVER_TIMESTAMP,
        }
    )
    return {**result, "identificationId": ref.id, "remaining": _remaining(who), **({"mock": True} if mock else {})}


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
