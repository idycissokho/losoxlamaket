"""Règles métier des courses (CLAUDE.md §11)."""

# Nombre de livraisons sous lequel un coursier est « nouveau ».
NEW_COURIER_DELIVERIES = 5
MAX_CODE_ATTEMPTS = 5


def can_carry(deliveries: int, amount: float, new_courier_cap: float) -> bool:
    """Plafond d'argent pour les nouveaux coursiers (§11 : limiter le risque)."""
    return deliveries >= NEW_COURIER_DELIVERIES or amount <= new_courier_cap


def next_rating(avg: float | None, count: int | None, stars: int) -> tuple[float, int]:
    """Moyenne glissante de la note du coursier."""
    n = count or 0
    current = avg or 0
    total = n + 1
    return round((current * n + stars) / total, 2), total


def is_valid_stars(stars: object) -> bool:
    return isinstance(stars, int) and not isinstance(stars, bool) and 1 <= stars <= 5
