"""Contenu des notifications push (CLAUDE.md §10.4) : titres courts appuyés sur des emoji,
compréhensibles sans lire ; l'annonce wolof est jouée à l'ouverture de l'appli."""

PART = {
    "screen": "Écran",
    "battery": "Batterie",
    "charging_port": "Charge",
    "microphone": "Micro",
    "speaker": "Haut-parleur",
    "front_camera": "Caméra avant",
    "back_camera": "Caméra arrière",
    "flex": "Nappe",
    "back_glass": "Vitre arrière",
    "button": "Bouton",
}

VIBRATE = {
    "newRequest": [200, 100, 200, 100, 200],
    "offer": [120, 60, 120],
    "noStock": [80, 60, 80],
    "course": [300, 120, 300],
    "courierComing": [120, 60, 120],
    "piecePicked": [120, 60, 120],
    "delivered": [80, 50, 80, 50, 200],
    "paid": [80, 50, 200],
    "chooseDelivery": [300, 120, 300],
    "noCourier": [200, 100, 200, 100, 200],
    "courierUnavailable": [400, 150, 400, 150, 400],
    "deliverNow": [300, 120, 300],
    "sellerDelivering": [120, 60, 120],
    "courierLeft": [300, 120, 300],
    "pushTest": [100, 50, 100],
}


def money(n: float | None) -> str:
    return f"{round(n or 0):,} F".replace(",", " ")


def part(pid: object) -> str:
    return PART.get(str(pid), str(pid))


def build_message(kind: str, d: dict) -> dict:
    request_url = f"/demandes/{d.get('requestId')}"
    if kind == "newRequest":
        return {
            "kind": kind,
            "title": f"🔔 {part(d.get('partId'))} · {d.get('modelName')}",
            "body": f"📍 Place {d.get('place')}",
            "url": "/",
            "tag": f"req-{d.get('requestId')}",
        }
    if kind == "offer":
        return {
            "kind": kind,
            "title": f"✅ {d.get('sellerName')} : {money(d.get('price'))}",
            "body": ("🛵 " if d.get("delivery") == "courier" else "🏃 " if d.get("delivery") == "seller" else "") + f"📍 Place {d.get('place')}",
            "url": request_url,
            "tag": f"offer-{d.get('requestId')}",
        }
    if kind == "noStock":
        return {"kind": kind, "title": f"❌ {d.get('sellerName')}", "body": "Pas en stock", "url": request_url, "tag": f"offer-{d.get('requestId')}"}
    if kind == "chooseDelivery":
        return {
            "kind": kind,
            "title": f"✅ {part(d.get('partId'))} · {d.get('modelName')}",
            "body": "🛵 ✕ → 🏃" if d.get("noCourier") else "🛵 …",
            "url": "/",
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "courierUnavailable":
        return {"kind": kind, "title": "🛵 ✕", "body": f"📍 Place {d.get('place')}", "url": d.get("url") or "/", "tag": f"course-{d.get('courseId')}"}
    if kind == "deliverNow":
        return {
            "kind": kind,
            "title": f"✅ {part(d.get('partId'))} · {d.get('modelName')}",
            "body": f"🏃 → 📍 Place {d.get('place')}",
            "url": "/",
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "noCourier":
        return {"kind": kind, "title": "⏳ 🛵 ✕", "body": f"📍 Place {d.get('place')}", "url": d.get("url") or "/", "tag": f"course-{d.get('courseId')}"}
    if kind == "sellerDelivering":
        return {
            "kind": kind,
            "title": f"🏃 {d.get('sellerName')}",
            "body": f"📍 → Place {d.get('place')}",
            "url": request_url,
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "pushTest":
        return {"kind": kind, "title": "🔔 ✅ PièceVite", "body": "🔔 OK", "url": "/", "tag": "push-test"}
    if kind == "courierLeft":
        return {"kind": kind, "title": "🛵 ↩", "body": f"📍 Place {d.get('place')}", "url": d.get("url") or "/", "tag": f"course-{d.get('courseId')}"}
    if kind == "course":
        what = f" · {part(d.get('partId'))} {d.get('modelName')}" if d.get("partId") else ""
        route = f"🏪 {d.get('place')} → 🔧 {d.get('dropoff')}" if d.get("dropoff") else f"📍 Place {d.get('place')}"
        return {
            "kind": kind,
            "title": f"🛵 Course +{money(d.get('fee'))}{what}",
            "body": route,
            "url": "/",
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "courierComing":
        return {
            "kind": kind,
            "title": f"🏃 {d.get('courierName')}",
            "body": f"📍 → Place {d.get('place')}",
            "url": str(d.get("url") or "/"),
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "piecePicked":
        return {
            "kind": kind,
            "title": f"📦 {d.get('modelName')}",
            "body": f"🏃 → Place {d.get('place')}",
            "url": request_url,
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "delivered":
        return {
            "kind": kind,
            "title": f"✅ {d.get('modelName')}",
            "body": money(d.get("amount")),
            "url": str(d.get("url") or "/"),
            "tag": f"course-{d.get('courseId')}",
        }
    if kind == "paid":
        return {"kind": kind, "title": "💰 OK", "body": money(d.get("amount")), "url": "/", "tag": f"course-{d.get('courseId')}"}
    raise ValueError(kind)
