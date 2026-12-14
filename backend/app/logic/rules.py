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


# « En ligne » = appli ouverte récemment : le client écrit users.lastSeen toutes les 90 s.
PRESENCE_WINDOW_SECONDS = 240


def is_present(last_seen: datetime | None, now: datetime, window_s: float = PRESENCE_WINDOW_SECONDS) -> bool:
    """L'utilisateur a-t-il l'appli ouverte ? Sans lastSeen (appli fermée depuis, ou ancienne version) :
    absent. Mieux vaut dire « aucun coursier » au boutiquier que lui en promettre un qui est rentré chez lui."""
    if last_seen is None:
        return False
    return (now - last_seen).total_seconds() <= window_s


# Délai (s) avant d'alerter les coursiers si le boutiquier n'a pas choisi, puis entre deux relances
# des coursiers quand personne ne prend la course (choix du porteur du projet : 60 s).
COURIER_WAIT_SECONDS = 60


# Sans coursier au bout de ce délai (s), la course sort de la file des coursiers et le boutiquier
# et le réparateur sont prévenus « coursier pas disponible » (choix du porteur du projet : 2 min).
COURIER_TIMEOUT_SECONDS = 120


def tick_action(
    status: str,
    created_at: datetime | None,
    opened_at: datetime | None,
    last_reminder_at: datetime | None,
    now: datetime,
    wait_s: float = COURIER_WAIT_SECONDS,
    timeout_s: float = COURIER_TIMEOUT_SECONDS,
) -> str | None:
    """Que faire d'une course qui attend ?
    « open » : (ancien parcours) le boutiquier n'a pas choisi à temps, on alerte les coursiers ;
    « expire » : aucun coursier en timeout_s, la course sort de leur file ;
    « remind » : aucun coursier depuis wait_s, on les relance.
    Idempotent : l'heure de référence avance à chaque action, un second appel rapproché ne fait rien."""

    def elapsed(t: datetime | None) -> float:
        return (now - t).total_seconds() if t else -1

    if status == "a_choisir" and elapsed(created_at) >= wait_s:
        return "open"
    if status == "ouverte":
        if elapsed(opened_at) >= timeout_s:
            return "expire"
        if elapsed(last_reminder_at or opened_at) >= wait_s:
            return "remind"
    return None
