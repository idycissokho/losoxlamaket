"""Catalogue chargé depuis Firestore, gardé 10 min en mémoire."""

import time

from ..firebase import db
from ..logic.normalize import CatalogModel

TTL_S = 600
_cache: dict | None = None


def load_catalog() -> dict:
    global _cache
    if _cache and time.time() - _cache["at"] < TTL_S:
        return _cache
    models: dict[str, CatalogModel] = {}
    for d in db.collection("models").stream():
        v = d.to_dict() or {}
        models[d.id] = CatalogModel(
            id=d.id,
            brandId=str(v.get("brandId", "")),
            name=str(v.get("name", d.id)),
            releaseYear=v.get("releaseYear") if isinstance(v.get("releaseYear"), int) else None,
            camera=v.get("camera") if isinstance(v.get("camera"), str) else None,
            commonParts=[p for p in v.get("commonParts", []) if isinstance(p, str)],
        )
    parts = {d.id for d in db.collection("parts").stream()}
    _cache = {"at": time.time(), "models": models, "parts": parts}
    return _cache
