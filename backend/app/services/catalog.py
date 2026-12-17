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


_names: dict | None = None
NAMES_TTL_S = 120


def part_names() -> dict[str, str]:
    """Nom de chaque pièce du catalogue (renommée ou ajoutée dans le tableau de bord), relu toutes les 2 min."""
    global _names
    if _names and time.time() - _names["at"] < NAMES_TTL_S:
        return _names["names"]
    names = {}
    for d in db.collection("parts").stream():
        n = (d.to_dict() or {}).get("name")
        if isinstance(n, str) and n.strip():
            names[d.id] = n.strip()
    _names = {"at": time.time(), "names": names}
    return names
