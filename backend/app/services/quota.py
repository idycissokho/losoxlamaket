"""Quota journalier de photos analysées par l'IA (décision du porteur, déc. 2026 : 2 par jour et par utilisateur).
Compté par compte ; sans compte, par téléphone (identifiant tiré au hasard par l'appli), avec un plafond plus large
par adresse IP (plusieurs clients du marché passent souvent par la même IP de l'opérateur). Remis à zéro à minuit (Dakar = UTC)."""

import hashlib
from datetime import UTC, datetime

from google.cloud import firestore

from ..firebase import SERVER_TIMESTAMP, db


def today() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


def _ref(scope: str, key: str, day: str):
    return db.document(f"rateLimits/{hashlib.sha256(f'{scope}:{key}:{day}'.encode()).hexdigest()[:32]}")


def used(scope: str, key: str) -> int:
    snap = _ref(scope, key, today()).get()
    return int((snap.to_dict() or {}).get("count", 0)) if snap.exists else 0


def consume(scope: str, key: str) -> int:
    """Compte une photo analysée ; renvoie le total du jour."""
    day = today()
    ref = _ref(scope, key, day)

    @firestore.transactional
    def run(tx) -> int:
        snap = ref.get(transaction=tx)
        n = int((snap.to_dict() or {}).get("count", 0)) + 1 if snap.exists else 1
        tx.set(ref, {"count": n, "day": day, "scope": scope, "updatedAt": SERVER_TIMESTAMP})
        return n

    return run(db.transaction())
