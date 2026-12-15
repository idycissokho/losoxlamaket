"""Jeton Firebase (Authorization: Bearer …) → uid."""

from fastapi import Request
from firebase_admin import auth as fb_auth

from .errors import ApiError


def optional_uid(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return None
    try:
        return fb_auth.verify_id_token(header[7:].strip())["uid"]
    except Exception as e:  # jeton expiré, invalide, mauvais projet…
        raise ApiError("unauthenticated", "Connexion requise.") from e


def require_claims(request: Request) -> dict:
    """Le jeton vérifié en entier (uid, e-mail, méthode de connexion)."""
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        raise ApiError("unauthenticated", "Connexion requise.")
    try:
        return fb_auth.verify_id_token(header[7:].strip())
    except Exception as e:
        raise ApiError("unauthenticated", "Connexion requise.") from e


def require_uid(request: Request) -> str:
    uid = optional_uid(request)
    if not uid:
        raise ApiError("unauthenticated", "Connexion requise.")
    return uid


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")
