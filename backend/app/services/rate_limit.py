"""Limite d'appels par utilisateur (ou par IP pour les visiteurs) : protège le quota de l'API de vision."""

import hashlib
import time

from google.cloud import firestore

from ..errors import ApiError
from ..firebase import SERVER_TIMESTAMP, db


def enforce_rate_limit(scope: str, key: str, max_calls: int, window_ms: int) -> None:
    doc_id = hashlib.sha256(f"{scope}:{key}".encode()).hexdigest()[:32]
    ref = db.document(f"rateLimits/{doc_id}")
    now = int(time.time() * 1000)

    @firestore.transactional
    def run(tx):
        snap = ref.get(transaction=tx)
        d = snap.to_dict() if snap.exists else None
        if not d or now - d.get("start", 0) > window_ms:
            tx.set(ref, {"start": now, "count": 1, "scope": scope, "updatedAt": SERVER_TIMESTAMP})
            return
        if d.get("count", 0) >= max_calls:
            raise ApiError("resource-exhausted", "Trop de demandes, réessayez plus tard.")
        tx.update(ref, {"count": d["count"] + 1, "updatedAt": SERVER_TIMESTAMP})

    run(db.transaction())
