"""Administrateur : validation des coursiers et indicateurs du pilote (CLAUDE.md §5.1, §12)."""

import time
from datetime import UTC, datetime

from fastapi import Request
from google.cloud.firestore_v1.base_query import FieldFilter

from .. import config
from ..auth import require_claims, require_uid
from ..errors import ApiError
from ..firebase import SERVER_TIMESTAMP, db, ms
from ..logic.admin_access import is_admin_login
from ..logic.stats import compute_stats
from . import callable_
from .util import require_id


def _require_admin(uid: str) -> dict:
    me = db.document(f"users/{uid}").get().to_dict() or {}
    if me.get("role") != "admin":
        raise ApiError("permission-denied", "Réservé à l’administrateur.")
    return me


@callable_("adminLogin")
def admin_login(request: Request, data: dict) -> dict:
    """Connexion au tableau de bord par e-mail + mot de passe : si l'adresse est autorisée (ADMIN_EMAILS),
    le compte reçoit le rôle admin (écrit par le serveur : les règles l'interdisent aux clients)."""
    claims = require_claims(request)
    if not is_admin_login(claims, config.ADMIN_EMAILS):
        raise ApiError("permission-denied", "Adresse non autorisée.")
    uid = claims["uid"]
    email = claims["email"].strip().lower()
    ref = db.document(f"users/{uid}")
    if (ref.get().to_dict() or {}).get("role") != "admin":
        ref.set(
            {
                "role": "admin",
                "firstName": "Admin",
                "lastName": "",
                "name": "Admin",
                "email": email,
                "phone": "",
                "place": "",
                "hasVoiceName": False,
                "createdAt": SERVER_TIMESTAMP,
            }
        )
    return {"ok": True}


@callable_("setCourierStatus")
def set_courier_status(request: Request, data: dict) -> dict:
    uid = require_uid(request)
    target = require_id(data.get("uid"), "uid")
    status = data.get("status")
    if status not in ("active", "suspended", "refused"):
        raise ApiError("invalid-argument", "Statut invalide.")
    admin = _require_admin(uid)
    ref = db.document(f"users/{target}")
    if (ref.get().to_dict() or {}).get("role") != "courier":
        raise ApiError("failed-precondition", "Ce n’est pas un coursier.")
    ref.update(
        {
            "courier.status": status,
            "courier.available": False,
            # Pièce d'identité vérifiée sans stocker son numéro (§10.3).
            "courier.verifiedBy": admin.get("name") or uid,
            "courier.verifiedAt": SERVER_TIMESTAMP,
        }
    )
    return {"ok": True}


@callable_("adminResetPin")
def admin_reset_pin(request: Request, data: dict) -> dict:
    """Code oublié : l'admin efface le code secret ; à la prochaine connexion, l'utilisateur en choisit un
    nouveau (son compte, son profil et son historique restent)."""
    _require_admin(require_uid(request))
    target = require_id(data.get("uid"), "uid")
    db.document(f"pins/{target}").delete()
    return {"ok": True}


@callable_("pilotStats")
def pilot_stats(request: Request, data: dict) -> dict:
    _require_admin(require_uid(request))
    try:
        n_days = min(60, max(1, int(data.get("days") or 14)))
    except (TypeError, ValueError):
        n_days = 14
    now = int(time.time() * 1000)
    since = datetime.fromtimestamp((now - n_days * 86_400_000) / 1000, tz=UTC)
    reqs = db.collection("requests").where(filter=FieldFilter("createdAt", ">=", since)).select(["createdAt", "firstOfferAt", "status"]).stream()
    courses = list(db.collection("courses").where(filter=FieldFilter("createdAt", ">=", since)).order_by("createdAt", direction="DESCENDING").stream())
    stats = compute_stats(
        [{"createdAt": ms(d.get("createdAt")) or now, "firstOfferAt": ms(d.to_dict().get("firstOfferAt")), "status": d.get("status")} for d in reqs],
        [
            {
                "createdAt": ms(c.get("createdAt")) or now,
                "deliveredAt": ms((c.to_dict() or {}).get("deliveredAt")),
                "courierUid": (c.to_dict() or {}).get("courierUid"),
                "courierName": (c.to_dict() or {}).get("courierName"),
                "fee": float((c.to_dict() or {}).get("fee") or 0),
                "status": c.get("status"),
            }
            for c in courses
        ],
        n_days,
        now,
    )
    recent = [
        {
            "id": c.id,
            "status": d.get("status"),
            "paymentStatus": d.get("paymentStatus"),
            "courierName": d.get("courierName"),
            "sellerName": d.get("sellerName"),
            "amountToCollect": d.get("amountToCollect"),
            "createdAt": ms(d.get("createdAt")),
        }
        for c in courses[:20]
        for d in [c.to_dict() or {}]
    ]
    return {**stats, "recentCourses": recent}
