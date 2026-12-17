"""Journal de tout ce qui se passe (tableau de bord admin) : qui (nom, rôle, place), quoi, quand,
sur quelle demande / course. Écrit par le serveur seulement, lu par l'admin (règles Firestore).
Une écriture par action ; jamais bloquante : une erreur de journal n'empêche pas l'action."""

from ..firebase import SERVER_TIMESTAMP, db, log

# Appels qui ne racontent rien (lectures, réveils) : pas journalisés.
SKIP = {"phoneStatus", "pilotStats", "identifyQuota"}
LOGINS = ("pinLogin", "pinRegister")  # le code secret n'est jamais journalisé, seulement le numéro
IDS = ("requestId", "courseId", "offerId")


def _actor(uid: str | None) -> dict:
    if not uid:
        return {"uid": None, "name": None, "role": "system" if uid is None else None, "place": None}
    u = db.document(f"users/{uid}").get().to_dict() or {}
    return {"uid": uid, "name": u.get("name"), "role": u.get("role"), "place": u.get("place")}


def _detail(name: str, data: dict, result) -> dict | None:
    """Ce qui distingue l'action (prix, code bon/faux, note…). None = rien à journaliser."""
    r = result if isinstance(result, dict) else {}
    if name == "courseTick":
        return None  # déjà journalisé par record_system("auto_…") quand il se passe quelque chose
    if name == "courierSync":
        return {} if r.get("cleared") else None
    if name == "sweepOpenCourses":
        return {"removed": r["removed"]} if r.get("removed") else None
    if name == "offerCreated":
        o = db.document(f"requests/{data.get('requestId')}/offers/{data.get('offerId')}").get().to_dict() or {}
        return {"available": o.get("available"), "price": o.get("price"), "quality": o.get("quality"), "delivery": o.get("delivery")}
    if name == "deliverCourse":
        return {"codeOk": bool(r.get("ok")), "amount": r.get("amountToCollect"), "attemptsLeft": r.get("attemptsLeft")}
    if name == "rateCourier":
        return {"stars": data.get("stars")}
    if name == "setCourierStatus":
        return {"target": data.get("uid"), "status": data.get("status")}
    if name == "acceptOffer":
        return {"amount": r.get("amountToCollect")}
    if name in LOGINS:
        return {"phone": data.get("phone")}
    if name == "identifyPhone":
        c = (r.get("candidates") or [{}])[0] if isinstance(r.get("candidates"), list) else {}
        return {"modelId": c.get("modelId"), "confidence": c.get("confidence")}
    return {}


def record(name: str, uid: str | None, data: dict, result=None, error: str | None = None) -> None:
    if name in SKIP:
        return
    try:
        detail = ({"phone": data.get("phone")} if name in LOGINS else {}) if error else _detail(name, data, result)
        if detail is None:
            return
        if name in LOGINS and isinstance(result, dict):
            uid = result.get("uid") or uid
        doc = {
            "at": SERVER_TIMESTAMP,
            "kind": name,
            "ok": error is None,
            "actor": _actor(uid) if uid else {"uid": None, "name": None, "role": "visitor", "place": None},
            **{k: data.get(k) for k in IDS if isinstance(data.get(k), str)},
            "detail": detail,
        }
        if error:
            doc["error"] = error
        db.collection("events").add(doc)
    except Exception:  # noqa: BLE001 — le journal ne doit jamais casser une action
        log.exception("[events] %s", name)


def record_system(kind: str, **ids) -> None:
    """Actions automatiques (relance, expiration, sans coursier) : acteur « système »."""
    try:
        db.collection("events").add(
            {"at": SERVER_TIMESTAMP, "kind": kind, "ok": True, "actor": {"uid": None, "name": None, "role": "system", "place": None}, **ids, "detail": {}}
        )
    except Exception:  # noqa: BLE001
        log.exception("[events] %s", kind)
