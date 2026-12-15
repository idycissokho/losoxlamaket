"""Code secret à 4 chiffres (décision du porteur, déc. 2026 : pas de SMS pour le moment).
Jamais stocké en clair : PBKDF2-SHA256 salé, comparaison à temps constant. Logique pure, testée."""

import hashlib
import hmac
import re
import secrets

PIN_LEN = 4
ITERATIONS = 120_000
MAX_ATTEMPTS = 5  # codes faux d'affilée avant blocage
LOCK_MINUTES = 15


def is_valid_pin(pin: object) -> bool:
    return isinstance(pin, str) and re.fullmatch(rf"\d{{{PIN_LEN}}}", pin) is not None


def is_valid_phone(phone: object) -> bool:
    return isinstance(phone, str) and re.fullmatch(r"\+221\d{9}", phone) is not None


def hash_pin(pin: str, salt: str | None = None) -> dict:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return {"salt": salt, "hash": digest, "iterations": ITERATIONS}


def verify_pin(pin: str, stored: dict) -> bool:
    if not is_valid_pin(pin) or not stored.get("salt") or not stored.get("hash"):
        return False
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(stored["salt"]), int(stored.get("iterations") or ITERATIONS)).hex()
    return hmac.compare_digest(digest, stored["hash"])
