"""Code de livraison à 4 chiffres (CLAUDE.md §10.3) : généré et vérifié côté serveur, stocké haché."""

import hashlib
import hmac
import re
import secrets


def generate_code() -> str:
    return f"{secrets.randbelow(10_000):04d}"


def hash_code(code: str, salt: str) -> str:
    return hashlib.sha256(f"{salt}:{code}".encode()).hexdigest()


def verify_code(code: str, salt: str, expected_hash: str | None) -> bool:
    if not isinstance(code, str) or not re.fullmatch(r"\d{4}", code) or not expected_hash:
        return False
    return hmac.compare_digest(hash_code(code, salt), expected_hash)


def amount_to_collect(piece_price: float, fee: float) -> int:
    """Prix de la pièce + frais de course = montant à encaisser à la livraison (§11)."""
    return round(piece_price) + round(fee)
