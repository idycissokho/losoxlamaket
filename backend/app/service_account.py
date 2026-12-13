"""Lecture du compte de service Firebase (sans effet de bord, testable)."""

import base64
import binascii
import json
import os


def load_service_account(raw: str) -> dict:
    """Compte de service : contenu JSON (avec ou sans guillemets autour), JSON en base64,
    ou chemin d'un fichier (ex. « Secret Files » de Render : /etc/secrets/…). Ne journalise jamais la clé."""
    value = raw.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
        value = value[1:-1].strip()
    if value.startswith("{"):
        return json.loads(value)
    if os.path.isfile(value):
        with open(value, encoding="utf-8") as fh:
            return json.load(fh)
    try:
        decoded = base64.b64decode(value, validate=True).decode("utf-8").strip()
        if decoded.startswith("{"):
            return json.loads(decoded)
    except (binascii.Error, UnicodeDecodeError, ValueError):
        pass
    raise RuntimeError(
        "FIREBASE_SERVICE_ACCOUNT invalide : collez le CONTENU du fichier JSON (il commence par « { »), "
        f"ou le chemin d'un fichier secret. Reçu : {len(value)} caractère(s), commençant par « {value[:1] or '∅'} »."
    )
