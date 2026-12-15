"""Qui peut ouvrir le tableau de bord : une adresse autorisée, connectée par e-mail + mot de passe."""


def is_admin_login(claims: dict, allowed: set[str]) -> bool:
    email = (claims.get("email") or "").strip().lower()
    provider = (claims.get("firebase") or {}).get("sign_in_provider")
    return bool(email) and email in allowed and provider == "password"
