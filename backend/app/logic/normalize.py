"""Validation de la réponse du modèle de vision contre le catalogue (CLAUDE.md §9).
L'agent propose, il ne décide jamais : on garde au plus 3 candidats connus du catalogue."""

import math
import re
from dataclasses import dataclass, field
from typing import Any

MAX_CANDIDATES = 3
DEFAULT_COMMON_PARTS = ["screen", "battery", "charging_port"]


@dataclass
class CatalogModel:
    id: str
    brandId: str
    name: str
    releaseYear: int | None = None
    camera: str | None = None
    commonParts: list[str] = field(default_factory=list)


def normalize_result(raw: Any, models: dict[str, CatalogModel], part_ids: set[str]) -> dict:
    obj = raw if isinstance(raw, dict) else {}
    raw_candidates = obj.get("candidates") if isinstance(obj.get("candidates"), list) else []

    seen: set[str] = set()
    candidates = []
    for c in raw_candidates:
        if not isinstance(c, dict) or not isinstance(c.get("modelId"), str):
            continue
        m = models.get(c["modelId"])
        if not m or m.id in seen:
            continue
        seen.add(m.id)
        conf = c.get("confidence")
        conf = conf if isinstance(conf, (int, float)) and not isinstance(conf, bool) and math.isfinite(conf) else 0
        candidates.append(
            {
                "modelId": m.id,
                "brandId": m.brandId,
                "name": m.name,
                "releaseYear": m.releaseYear,
                "camera": m.camera,
                "confidence": round(min(1, max(0, conf)) * 100) / 100,
            }
        )
    candidates.sort(key=lambda x: x["confidence"], reverse=True)
    top = candidates[:MAX_CANDIDATES]

    part = obj.get("part") if isinstance(obj.get("part"), str) and obj.get("part") in part_ids else None
    clues = [s.strip()[:80] for s in (obj.get("clues") if isinstance(obj.get("clues"), list) else []) if isinstance(s, str) and s.strip()][:4]

    guess = _guess(obj.get("guess"))
    facts = _facts(obj.get("facts")) if guess else []
    best = models.get(top[0]["modelId"]) if top else None
    common = best.commonParts if best and best.commonParts else DEFAULT_COMMON_PARTS
    return {
        "candidates": top,
        "part": part,
        "clues": clues,
        "commonParts": [p for p in common if p in part_ids],
        "guess": guess,
        "facts": facts,
        "unknown": len(top) == 0 and guess is None,
    }


def _text(v: Any, n: int) -> str:
    return re.sub(r"\s+", " ", v).strip()[:n] if isinstance(v, str) else ""


_VAGUE = re.compile(r"inconnu|unknown|g[ée]n[ée]rique|generic|non identifi|ind[ée]termin", re.IGNORECASE)


def _guess(raw: Any) -> dict | None:
    """Ce que l'IA voit, même hors catalogue (marque, modèle, année) ; nettoyé, jamais de texte long."""
    if not isinstance(raw, dict):
        return None
    brand, name = _text(raw.get("brand"), 24), _text(raw.get("name"), 40)
    if not name or _VAGUE.search(f"{brand} {name}"):
        return None  # « Inconnue », « générique » : mieux vaut « Pas reconnu » qu'un nom vide de sens
    year = raw.get("year")
    year = year if isinstance(year, int) and not isinstance(year, bool) and 2000 <= year <= 2035 else None
    conf = raw.get("confidence")
    conf = conf if isinstance(conf, (int, float)) and not isinstance(conf, bool) and math.isfinite(conf) else 0.5
    return {"brand": brand, "name": name, "year": year, "confidence": round(min(1, max(0, conf)) * 100) / 100}


def _facts(raw: Any) -> list[dict]:
    """Fiche courte « selon l'IA » (écran, batterie, puce…) : 4 lignes au plus, textes courts."""
    out = []
    for f in raw if isinstance(raw, list) else []:
        if isinstance(f, dict):
            label, value = _text(f.get("label"), 16), _text(f.get("value"), 32)
            if label and value:
                out.append({"label": label, "value": value})
    return out[:4]


_B64 = re.compile(r"^[A-Za-z0-9+/]+=*$")


def parse_image(data: Any) -> tuple[str, str] | None:
    """Retire un éventuel préfixe data: et vérifie que l'image est du base64 raisonnable (≤ 300 Ko)."""
    if not isinstance(data, dict) or not isinstance(data.get("image"), str):
        return None
    mime = data.get("mimeType")
    mime = mime if isinstance(mime, str) and re.fullmatch(r"image/(jpeg|png|webp)", mime) else "image/jpeg"
    b64 = re.sub(r"^data:image/\w+;base64,", "", data["image"])
    if len(b64) < 100 or len(b64) > 400_000 or not _B64.match(b64):
        return None
    return b64, mime
