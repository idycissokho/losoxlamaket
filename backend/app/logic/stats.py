"""Indicateurs du pilote (CLAUDE.md §12), calcul pur."""

from datetime import UTC, datetime

MIN = 60_000
CLOSED = {"expiree", "annulee", "cloturee", "livree", "course_ouverte", "course_prise", "piece_recuperee"}


def _median(xs: list[float]) -> float | None:
    if not xs:
        return None
    s = sorted(xs)
    m = len(s) // 2
    return round((s[m] if len(s) % 2 else (s[m - 1] + s[m]) / 2) * 10) / 10


def _mean(xs: list[float]) -> float | None:
    return round(sum(xs) / len(xs) * 10) / 10 if xs else None


def day_key(ms: int) -> str:
    """Jour AAAA-MM-JJ, heure de Dakar (UTC+0)."""
    return datetime.fromtimestamp(ms / 1000, tz=UTC).strftime("%Y-%m-%d")


def compute_stats(requests: list[dict], courses: list[dict], n_days: int, now: int) -> dict:
    days = [{"day": day_key(now - i * 86_400_000), "requests": 0} for i in range(n_days - 1, -1, -1)]
    index = {d["day"]: i for i, d in enumerate(days)}
    for r in requests:
        i = index.get(day_key(r["createdAt"]))
        if i is not None:
            days[i]["requests"] += 1

    offer_delays = [(r["firstOfferAt"] - r["createdAt"]) / MIN for r in requests if r.get("firstOfferAt")]
    delivery_delays = [(c["deliveredAt"] - c["createdAt"]) / MIN for c in courses if c.get("deliveredAt")]

    closed = [r for r in requests if r["status"] in CLOSED]
    no_offer = [r for r in closed if not r.get("firstOfferAt")]

    by_courier: dict[str, dict] = {}
    for c in courses:
        if not c.get("courierUid") or not c.get("deliveredAt"):
            continue
        e = by_courier.setdefault(c["courierUid"], {"uid": c["courierUid"], "name": c.get("courierName") or "?", "deliveries": 0, "earned": 0})
        e["deliveries"] += 1
        e["earned"] += c.get("fee") or 0

    return {
        "days": days,
        "totalRequests": len(requests),
        "requestToOffer": {"median": _median(offer_delays), "mean": _mean(offer_delays)},
        "acceptToDelivery": {"median": _median(delivery_delays), "mean": _mean(delivery_delays)},
        "noOfferRate": round(len(no_offer) / len(closed) * 1000) / 10 if closed else None,
        "couriers": sorted(by_courier.values(), key=lambda e: e["deliveries"], reverse=True),
    }
