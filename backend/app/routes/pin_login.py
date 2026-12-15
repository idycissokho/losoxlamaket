"""Connexion par numéro + code secret à 4 chiffres (décision du porteur, déc. 2026 : pas de SMS pour le moment).
Première fois : le numéro n'a pas de code → l'appli fait choisir et confirmer un code (pinRegister).
Ensuite : numéro + code (pinLogin). Le code haché est dans pins/{uid}, illisible par les clients (règles).
5 codes faux d'affilée → numéro bloqué 15 min. Code oublié : l'admin l'efface (adminResetPin)."""

from datetime import UTC, datetime, timedelta

from fastapi import Request
from firebase_admin import auth as fb_auth
from google.cloud import firestore

from ..auth import client_ip
from ..errors import ApiError
from ..firebase import SERVER_TIMESTAMP, db, log
from ..logic.pin import LOCK_MINUTES, MAX_ATTEMPTS, hash_pin, is_valid_phone, is_valid_pin, verify_pin
from ..services.rate_limit import enforce_rate_limit
from . import callable_


def _phone(data: dict) -> str:
    phone = str(data.get("phone") or "")
    if not is_valid_phone(phone):
        raise ApiError("invalid-argument", "Numéro invalide.")
    return phone


def _uid_of(phone: str) -> str | None:
    try:
        return fb_auth.get_user_by_phone_number(phone).uid
    except fb_auth.UserNotFoundError:
        return None


def _token(uid: str) -> str:
    t = fb_auth.create_custom_token(uid)
    return t.decode() if isinstance(t, bytes) else t


@callable_("phoneStatus")
def phone_status(request: Request, data: dict) -> dict:
    """Ce numéro a-t-il déjà un code ? (oui → « Votre code » ; non → « Choisissez un code »)."""
    phone = _phone(data)
    enforce_rate_limit("phoneStatus", client_ip(request), 60, 10 * 60_000)
    uid = _uid_of(phone)
    return {"registered": bool(uid and db.document(f"pins/{uid}").get().exists)}


@callable_("pinRegister")
def pin_register(request: Request, data: dict) -> dict:
    """Première connexion : enregistre le code (haché) et renvoie un jeton de connexion."""
    phone = _phone(data)
    pin = data.get("pin")
    if not is_valid_pin(pin):
        raise ApiError("invalid-argument", "Code à 4 chiffres.")
    enforce_rate_limit("pinRegister", client_ip(request), 20, 10 * 60_000)
    uid = _uid_of(phone) or fb_auth.create_user(phone_number=phone).uid
    ref = db.document(f"pins/{uid}")

    @firestore.transactional
    def run(tx):
        if ref.get(transaction=tx).exists:
            raise ApiError("already-exists", "Ce numéro a déjà un code.")
        tx.set(ref, {**hash_pin(pin), "attempts": 0, "createdAt": SERVER_TIMESTAMP})

    run(db.transaction())
    log.info("[auth] code créé %s", uid)
    return {"token": _token(uid), "uid": uid}


@callable_("pinLogin")
def pin_login(request: Request, data: dict) -> dict:
    phone = _phone(data)
    pin = str(data.get("pin") or "")
    enforce_rate_limit("pinLogin", client_ip(request), 40, 10 * 60_000)
    uid = _uid_of(phone)
    ref = db.document(f"pins/{uid}") if uid else None
    snap = ref.get() if ref else None
    if not snap or not snap.exists:
        raise ApiError("not-found", "Pas encore de code.")
    d = snap.to_dict() or {}
    now = datetime.now(UTC)
    locked = d.get("lockedUntil")
    if locked and locked > now:
        minutes = max(1, int((locked - now).total_seconds() // 60) + 1)
        raise ApiError("resource-exhausted", f"Bloqué {minutes} min.")
    if not verify_pin(pin, d):
        attempts = int(d.get("attempts") or 0) + 1
        if attempts >= MAX_ATTEMPTS:
            ref.update({"attempts": 0, "lockedUntil": now + timedelta(minutes=LOCK_MINUTES)})
            raise ApiError("resource-exhausted", f"Bloqué {LOCK_MINUTES} min.")
        ref.update({"attempts": attempts})
        raise ApiError("permission-denied", f"Code faux. {MAX_ATTEMPTS - attempts} essai(s).")
    if d.get("attempts") or locked:
        ref.update({"attempts": 0, "lockedUntil": firestore.DELETE_FIELD})
    return {"token": _token(uid), "uid": uid}
