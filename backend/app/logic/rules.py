"""Règles métier des courses (CLAUDE.md §11)."""

from datetime import datetime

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


# Délai (s) avant d'alerter les coursiers si le boutiquier n'a pas choisi, puis entre deux relances
# des coursiers quand personne ne prend la course (choix du porteur du projet : 60 s).
COURIER_WAIT_SECONDS = 60


def tick_action(
    status: str,
    created_at: datetime | None,
    opened_at: datetime | None,
    last_reminder_at: datetime | None,
    now: datetime,
    wait_s: float = COURIER_WAIT_SECONDS,
) -> str | None:
    """Que faire d'une course qui attend ? « open » : le boutiquier n'a pas choisi à temps, on alerte
    les coursiers ; « remind » : aucun coursier ne l'a prise, on relance. Idempotent : l'heure de
    référence avance à chaque action, un second appel rapproché ne fait rien."""

    def elapsed(t: datetime | None) -> float:
        return (now - t).total_seconds() if t else -1

    if status == "a_choisir" and elapsed(created_at) >= wait_s:
        return "open"
    if status == "ouverte" and elapsed(last_reminder_at or opened_at) >= wait_s:
        return "remind"
    return None
