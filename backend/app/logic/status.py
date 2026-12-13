"""Statuts d'une demande (CLAUDE.md §4) et règle d'expiration."""

REQUEST_STATUSES = (
    "envoyee",
    "offres_recues",
    "offre_acceptee",
    "course_ouverte",
    "course_prise",
    "piece_recuperee",
    "livree",
    "cloturee",
    "annulee",
    "expiree",
)

# Statuts où une demande peut encore expirer : aucune offre acceptée.
EXPIRABLE = ("envoyee",)


def is_expired(status: str, created_at_ms: int, now_ms: int, expiry_minutes: int) -> bool:
    return status in EXPIRABLE and now_ms - created_at_ms >= expiry_minutes * 60_000
