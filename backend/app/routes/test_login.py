"""Connexion de la phase de test (décision du porteur, déc. 2026) : pas de SMS, le code est le même
pour tous (123456). Le compte existant du numéro est retrouvé (même profil, même historique) ;
sinon il est créé. À couper avant l'ouverture au public : TEST_LOGIN_CODE vide, ou config/app.testLogin = false."""

import re

from fastapi import Request
from firebase_admin import auth as fb_auth

from .. import config
from ..errors import ApiError
from ..firebase import db, log
from ..services.rate_limit import enforce_rate_limit
from . import callable_


def _test_code() -> str:
    if not config.TEST_LOGIN_CODE:
        return ""
    if (db.document("config/app").get().to_dict() or {}).get("testLogin") is False:
        return ""
    return config.TEST_LOGIN_CODE


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() or (request.client.host if request.client else "?")


@callable_("loginMode")
def login_mode(request: Request, data: dict) -> dict:
    """« test » : code unique, pas de SMS ; « sms » : vraie connexion Firebase par SMS."""
    return {"mode": "test" if _test_code() else "sms"}


@callable_("testLogin")
def test_login(request: Request, data: dict) -> dict:
    code = _test_code()
    if not code:
        raise ApiError("failed-precondition", "Connexion par SMS.")
    phone = str(data.get("phone") or "")
    if not re.fullmatch(r"\+221\d{9}", phone):
        raise ApiError("invalid-argument", "Numéro invalide.")
    enforce_rate_limit("testLogin", _client_ip(request), 30, 10 * 60_000)
    if str(data.get("code") or "") != code:
        raise ApiError("permission-denied", "Code faux.")
    try:
        uid = fb_auth.get_user_by_phone_number(phone).uid
    except fb_auth.UserNotFoundError:
        uid = fb_auth.create_user(phone_number=phone).uid
        log.info("[auth] compte créé (phase de test) %s", uid)
    token = fb_auth.create_custom_token(uid)
    return {"token": token.decode() if isinstance(token, bytes) else token, "uid": uid}
