"""« Tout effacer » (décision du porteur, déc. 2026 : repartir de zéro avec la connexion par code secret).
Efface tous les utilisateurs (comptes de connexion compris) et tout ce qu'ils ont produit : demandes, offres,
courses, notes, journal, photos. Garde : les comptes admin (e-mail), le catalogue, les réglages, les voix wolof
enregistrées par l'admin. Admin seulement, avec le mot de confirmation tapé à la main."""

from fastapi import Request
from firebase_admin import auth as fb_auth
from google.cloud.firestore_v1.base_query import FieldFilter

from ..auth import require_uid
from ..errors import ApiError
from ..firebase import db, log
from . import callable_
from .admin import _require_admin

CONFIRM = "EFFACER"
# Tout ce que les utilisateurs produisent (sous-collections comprises).
COLLECTIONS = ("requests", "courses", "openCourses", "ratings", "events", "identifications", "rateLimits", "pins")


@callable_("adminWipe")
def admin_wipe(request: Request, data: dict) -> dict:
    uid = require_uid(request)
    _require_admin(uid)
    if data.get("confirm") != CONFIRM:
        raise ApiError("invalid-argument", f"Tapez {CONFIRM} pour confirmer.")
    admins = {d.id for d in db.collection("users").where(filter=FieldFilter("role", "==", "admin")).select([]).stream()}
    admins.add(uid)
    counts: dict[str, int] = {}

    for name in COLLECTIONS:
        n = sum(1 for _ in db.collection(name).select([]).stream())
        db.recursive_delete(db.collection(name))
        counts[name] = n

    users = [d for d in db.collection("users").select([]).stream() if d.id not in admins]
    for d in users:
        db.recursive_delete(d.reference)  # profil + jetons de notification + lignes cachées
    counts["users"] = len(users)

    media = [d for d in db.collection("media").select(["owner"]).stream() if (d.to_dict() or {}).get("owner") not in admins]
    for d in media:
        d.reference.delete()
    counts["media"] = len(media)

    to_delete = [u.uid for u in fb_auth.list_users().iterate_all() if u.uid not in admins]
    for i in range(0, len(to_delete), 1000):
        fb_auth.delete_users(to_delete[i : i + 1000])
    counts["accounts"] = len(to_delete)

    log.warning("[admin] tout effacé par %s : %s", uid, counts)
    return {"ok": True, "counts": counts}
