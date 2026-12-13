import re

from ..errors import ApiError
from ..firebase import db

_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def require_id(v: object, name: str) -> str:
    if not isinstance(v, str) or not _ID.match(v):
        raise ApiError("invalid-argument", f"{name} invalide.")
    return v


def config_value(key: str, default: int) -> int:
    v = (db.document("config/app").get().to_dict() or {}).get(key)
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else default


def get_or_404(snap, what: str):
    if not snap.exists:
        raise ApiError("not-found", f"{what} introuvable.")
    return snap
