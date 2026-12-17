"""Courses : choix du boutiquier (Je livre / Coursier), attribution (verrou), relances, remise,
livraison par code, encaissement, note (CLAUDE.md §4, §10.3, §11)."""

from datetime import UTC, datetime, timedelta

from fastapi import Request
from google.cloud import firestore

from .. import config
from ..auth import require_uid
from ..errors import ApiError
from ..firebase import DELETE_FIELD, SERVER_TIMESTAMP, Increment, db, log
from ..logic.code import verify_code
from ..logic.rules import COURIER_TIMEOUT_SECONDS, COURIER_WAIT_SECONDS, MAX_CODE_ATTEMPTS, can_carry, is_present, is_valid_stars, next_rating, tick_action
from ..services.events import record_system
from ..services.push import send_to_users
from . import callable_
from .util import config_value, get_or_404, require_id


def _course(tx, course_id: str):
    ref = db.document(f"courses/{course_id}")
    snap = get_or_404(ref.get(transaction=tx), "Course")
    return ref, snap.to_dict(), db.document(f"requests/{snap.get('requestId')}")


def _base(course_id: str, c: dict) -> dict:
    return {"courseId": course_id, "requestId": c.get("requestId"), "modelName": c.get("modelName"), "partId": c.get("partId"), "partName": c.get("partName")}


def available_couriers(present_only: bool = False) -> list[str]:
    """Coursiers validés et « Disponible ». present_only : seulement ceux qui ont l'appli ouverte
    (lastSeen récent) : c'est ce qui décide « aucun coursier actif » pour le boutiquier."""
    from google.cloud.firestore_v1.base_query import FieldFilter

    now = datetime.now(UTC)
    q = (
        db.collection("users")
        .where(filter=FieldFilter("role", "==", "courier"))
        .where(filter=FieldFilter("courier.available", "==", True))
        .select(["courier.status", "lastSeen"])
    )
    out = []
    for d in q.stream():
        u = d.to_dict() or {}
        if (u.get("courier") or {}).get("status") != "active":
            continue
        if present_only and not is_present(u.get("lastSeen"), now):
            continue
        out.append(d.id)
    return out


MAX_ACTIVE_COURSES = 3


def open_summary(c: dict) -> dict:
    """Ce que les coursiers voient avant de prendre (décision du porteur, déc. 2026) : boutique et atelier
    (nom + place), modèle, pièce, gain et montant à encaisser. Pas de numéro de téléphone."""
    return {
        "sellerUid": c.get("sellerUid"),
        "sellerName": c.get("sellerName"),
        "pickupPlace": c.get("pickupPlace"),
        "repairerName": c.get("repairerName"),
        "dropoffPlace": c.get("dropoffPlace"),
        "modelName": c.get("modelName"),
        "partId": c.get("partId"),
        "partName": c.get("partName"),
        "fee": c.get("fee"),
        "amountToCollect": c.get("amountToCollect"),
        "createdAt": SERVER_TIMESTAMP,
    }


def course_push(course_id: str, c: dict) -> dict:
    return {
        "courseId": course_id,
        "fee": c.get("fee"),
        "place": c.get("pickupPlace"),
        "dropoff": c.get("dropoffPlace"),
        "partId": c.get("partId"),
        "partName": c.get("partName"),
        "modelName": c.get("modelName"),
        "sellerName": c.get("sellerName"),
        "repairerName": c.get("repairerName"),
        "amount": c.get("amountToCollect"),
    }


def _alert_couriers(course_id: str, c: dict, exclude: str | None = None) -> None:
    send_to_users([u for u in available_couriers() if u != exclude], "course", course_push(course_id, c))


def _open_to_couriers(tx, ref, req_ref, course_id: str, c: dict, auto: bool) -> None:
    """La course devient visible des coursiers (openCourses : où récupérer, pas encore où livrer, §10.3)."""
    tx.update(
        ref,
        {"status": "ouverte", "mode": "courier", "openedAt": SERVER_TIMESTAMP, "reminders": 0, "lastReminderAt": DELETE_FIELD, "autoOpened": auto},
    )
    tx.update(req_ref, {"status": "course_ouverte", "updatedAt": SERVER_TIMESTAMP})
    tx.set(db.document(f"openCourses/{course_id}"), open_summary(c))


def _wait_seconds() -> int:
    return config_value("courierWaitSeconds", COURIER_WAIT_SECONDS)


def _timeout_seconds() -> int:
    return config_value("courierTimeoutSeconds", COURIER_TIMEOUT_SECONDS)


def _apply_tick(tx, ref, req_ref, course_id: str, c: dict, action: str | None) -> None:
    if action == "open":
        _open_to_couriers(tx, ref, req_ref, course_id, c, auto=True)
    elif action == "remind":
        tx.update(ref, {"reminders": (c.get("reminders") or 0) + 1, "lastReminderAt": SERVER_TIMESTAMP})
    elif action == "expire":
        # Personne n'a pris la course : elle sort de la file des coursiers ; le boutiquier choisit
        # « Je livre » ou relance « Coursier ».
        tx.update(ref, {"status": "sans_coursier", "expiredAt": SERVER_TIMESTAMP})
        tx.update(req_ref, {"status": "offre_acceptee", "updatedAt": SERVER_TIMESTAMP})
        tx.delete(db.document(f"openCourses/{course_id}"))


def _after_tick(course_id: str, c: dict, action: str | None) -> None:
    """Alertes après l'action (hors transaction)."""
    if action:
        record_system(f"auto_{action}", courseId=course_id, requestId=c.get("requestId"))
    if action in ("open", "remind"):
        _alert_couriers(course_id, c)
    if action in ("remind", "expire"):
        kind = "courierUnavailable" if action == "expire" else "noCourier"
        base = {**_base(course_id, c), "partId": c.get("partId"), "partName": c.get("partName")}
        send_to_users([c.get("sellerUid")], kind, {**base, "place": c.get("pickupPlace"), "url": "/"})
        send_to_users(
            [c.get("repairerUid")],
            kind,
            {**base, "place": c.get("dropoffPlace"), "url": f"/demandes/{c.get('requestId')}"},
        )


@callable_("callCourier")
def call_courier(request: Request, data: dict) -> dict:
    """Le boutiquier choisit « Coursier » (ou le relance après « coursier pas disponible ») :
    la course part aux coursiers disponibles."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        if c.get("sellerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre vente.")
        if c.get("status") == "ouverte":
            return c  # déjà ouverte (sans choix à temps) : rien à refaire
        if c.get("status") not in ("a_choisir", "sans_coursier"):
            raise ApiError("failed-precondition", "Livraison déjà organisée.")
        _open_to_couriers(tx, ref, req_ref, course_id, c, auto=False)
        return c

    c = run(db.transaction())
    _alert_couriers(course_id, c)
    return {"ok": True}


@callable_("sellerDelivers")
def seller_delivers(request: Request, data: dict) -> dict:
    """Le boutiquier choisit « Je livre » (tant qu'aucun coursier n'a pris la course) : pas de frais de course,
    il apporte la pièce et saisit le code du réparateur, comme un coursier."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        if c.get("sellerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre vente.")
        if c.get("status") not in ("a_choisir", "ouverte", "sans_coursier"):
            raise ApiError("failed-precondition", "Un coursier a déjà pris la course.")
        price = c.get("piecePrice") or 0
        tx.update(
            ref,
            {"status": "piece_recuperee", "mode": "seller", "fee": 0, "amountToCollect": price, "pickedUpAt": SERVER_TIMESTAMP},
        )
        tx.update(req_ref, {"status": "piece_recuperee", "amountToCollect": price, "updatedAt": SERVER_TIMESTAMP})
        tx.delete(db.document(f"openCourses/{course_id}"))
        return c, price

    c, price = run(db.transaction())
    send_to_users(
        [c.get("repairerUid")],
        "sellerDelivering",
        {**_base(course_id, c), "sellerName": c.get("sellerName"), "place": c.get("pickupPlace"), "amount": price},
    )
    return {"ok": True, "amountToCollect": price}


@callable_("courseTick")
def course_tick(request: Request, data: dict) -> dict:
    """Appelé par les applis ouvertes du boutiquier et du réparateur quand leur minuteur arrive à 0
    (pas de planificateur côté serveur). L'heure est vérifiée ici : appel en avance ou en double = rien."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")
    wait, timeout = _wait_seconds(), _timeout_seconds()

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        if uid not in (c.get("sellerUid"), c.get("repairerUid")):
            raise ApiError("permission-denied", "Ce n’est pas votre course.")
        action = tick_action(c.get("status"), c.get("createdAt"), c.get("openedAt"), c.get("lastReminderAt"), datetime.now(UTC), wait, timeout)
        _apply_tick(tx, ref, req_ref, course_id, c, action)
        return action, c

    action, c = run(db.transaction())
    if action:
        log.info("[courses] %s : %s", course_id, action)
    _after_tick(course_id, c, action)
    return {"action": action, "waitSeconds": wait}


def sweep_courses() -> dict:
    """Filet de sécurité de la tâche planifiée : courses oubliées quand aucune appli n'était ouverte."""
    from google.cloud.firestore_v1.base_query import FieldFilter

    done = 0
    wait, timeout = _wait_seconds(), _timeout_seconds()

    def action_of(c: dict) -> str | None:
        return tick_action(c.get("status"), c.get("createdAt"), c.get("openedAt"), c.get("lastReminderAt"), datetime.now(UTC), wait, timeout)

    q = db.collection("courses").where(filter=FieldFilter("status", "in", ["a_choisir", "ouverte"])).limit(200)
    for d in q.stream():
        if not action_of(d.to_dict() or {}):
            continue

        @firestore.transactional
        def run(tx, course_id=d.id):
            ref, cur, req_ref = _course(tx, course_id)
            action = action_of(cur)
            _apply_tick(tx, ref, req_ref, course_id, cur, action)
            return action, cur

        action, cur = run(db.transaction())
        _after_tick(d.id, cur, action)
        done += bool(action)
    log.info("[courses] %d course(s) relancée(s)", done)
    return {"courses": done, "openCards": sweep_open_courses()}


def sweep_open_courses() -> int:
    """Cartes « course ouverte » plus vieilles que le délai (2 min) : la course expire (sans_coursier,
    boutiquier et réparateur prévenus) ; si elle n'est plus ouverte (prise, livrée, effacée), la carte
    orpheline est supprimée. Le coursier ne la revoit jamais (décision du porteur, déc. 2026)."""
    from google.cloud.firestore_v1.base_query import FieldFilter

    wait, timeout = _wait_seconds(), _timeout_seconds()
    cutoff = datetime.now(UTC) - timedelta(seconds=timeout)
    done = 0
    for d in db.collection("openCourses").where(filter=FieldFilter("createdAt", "<=", cutoff)).limit(50).stream():
        snap = db.document(f"courses/{d.id}").get()
        if not snap.exists or (snap.to_dict() or {}).get("status") != "ouverte":
            d.reference.delete()
            done += 1
            continue

        @firestore.transactional
        def run(tx, course_id=d.id):
            ref, cur, req_ref = _course(tx, course_id)
            if cur.get("status") != "ouverte":
                tx.delete(db.document(f"openCourses/{course_id}"))
                return None, cur
            action = tick_action(cur.get("status"), cur.get("createdAt"), cur.get("openedAt"), cur.get("lastReminderAt"), datetime.now(UTC), wait, timeout)
            if action != "expire" and not cur.get("openedAt"):
                action = "expire"  # ancienne course sans heure d'ouverture : la carte est déjà trop vieille
            _apply_tick(tx, ref, req_ref, course_id, cur, action)
            return action, cur

        action, cur = run(db.transaction())
        _after_tick(d.id, cur, action)
        done += 1
    if done:
        log.info("[courses] %d carte(s) de course ouverte retirée(s)", done)
    return done


@callable_("sweepOpenCourses")
def sweep_open_courses_call(request: Request, data: dict) -> dict:
    """L'appli du coursier l'appelle quand elle cache une course de plus de 2 min : sans attendre la
    tâche planifiée (toutes les 10 min), la course sort de la file et boutiquier et réparateur sont prévenus."""
    uid = require_uid(request)
    user = db.document(f"users/{uid}").get().to_dict() or {}
    if user.get("role") not in ("courier", "admin"):
        raise ApiError("permission-denied", "Réservé aux coursiers.")
    return {"removed": sweep_open_courses(), "timeoutSeconds": _timeout_seconds()}


@callable_("claimCourse")
def claim_course(request: Request, data: dict) -> dict:
    """Le premier coursier qui touche « Prendre » a la course : une seule attribution."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")
    cap = config_value("newCourierCap", config.NEW_COURIER_CAP)
    user_ref = db.document(f"users/{uid}")

    active = len(_active_courses(uid))

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        user = user_ref.get(transaction=tx).to_dict() or {}
        courier = user.get("courier") or {}
        if user.get("role") != "courier" or courier.get("status") != "active":
            raise ApiError("permission-denied", "Coursier non validé.")
        # Plusieurs courses à la fois (jusqu'à 3) : une course en cours ne cache plus les nouvelles.
        # « Prendre » vaut « Disponible » : il a vu la course et la veut.
        if active >= MAX_ACTIVE_COURSES:
            raise ApiError("failed-precondition", "Trop de courses en cours.")
        if c.get("status") != "ouverte":
            raise ApiError("already-exists", "Course déjà prise.")
        if not can_carry(courier.get("deliveries") or 0, c.get("amountToCollect") or 0, cap):
            raise ApiError("failed-precondition", "Montant trop élevé pour un nouveau coursier.")
        tx.update(ref, {"courierUid": uid, "courierName": user.get("name"), "status": "prise", "takenAt": SERVER_TIMESTAMP})
        tx.update(req_ref, {"status": "course_prise", "courierUid": uid, "updatedAt": SERVER_TIMESTAMP})
        tx.update(user_ref, {"courier.currentCourseId": course_id, "courier.available": True})
        tx.delete(db.document(f"openCourses/{course_id}"))
        return c, user.get("name")

    c, name = run(db.transaction())
    base = _base(course_id, c)
    send_to_users(
        [c.get("repairerUid")], "courierComing", {**base, "courierName": name, "place": c.get("dropoffPlace"), "url": f"/demandes/{c.get('requestId')}"}
    )
    send_to_users([c.get("sellerUid")], "courierComing", {**base, "courierName": name, "place": c.get("pickupPlace"), "url": "/"})
    return {"ok": True}


def _busy_with(tx, uid: str, course_id: str | None) -> bool:
    """Vrai seulement si la course en mémoire est vraiment en cours pour ce coursier. Une course finie,
    effacée ou reprise par un autre (code bloqué, données de test) ne doit pas l'empêcher de voir les nouvelles."""
    if not course_id:
        return False
    snap = db.document(f"courses/{course_id}").get(transaction=tx)
    c = snap.to_dict() if snap.exists else None
    return bool(c) and c.get("courierUid") == uid and c.get("status") in ("prise", "piece_recuperee")


def _active_courses(uid: str) -> list:
    from google.cloud.firestore_v1.base_query import FieldFilter

    q = db.collection("courses").where(filter=FieldFilter("courierUid", "==", uid)).where(filter=FieldFilter("status", "in", ["prise", "piece_recuperee"]))
    return list(q.select([]).stream())


def _clear_current(tx, uid: str, course_id: str) -> dict:
    """currentCourseId (ancien client) : effacé seulement s'il désigne cette course."""
    snap = db.document(f"users/{uid}").get(transaction=tx)
    current = ((snap.to_dict() or {}).get("courier") or {}).get("currentCourseId")
    return {"courier.currentCourseId": DELETE_FIELD} if current == course_id else {}


@callable_("releaseCourse")
def release_course(request: Request, data: dict) -> dict:
    """Le coursier abandonne une course avant d'avoir la pièce : elle repart aux autres coursiers
    (alerte), le boutiquier et le réparateur sont prévenus. Personne ne reste bloqué."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        if c.get("courierUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre course.")
        if c.get("status") != "prise":
            raise ApiError("failed-precondition", "La pièce est déjà récupérée.")
        clear = _clear_current(tx, uid, course_id)
        tx.update(
            ref,
            {
                "status": "ouverte",
                "courierUid": None,
                "courierName": DELETE_FIELD,
                "takenAt": DELETE_FIELD,
                "openedAt": SERVER_TIMESTAMP,
                "reminders": 0,
                "lastReminderAt": DELETE_FIELD,
                "releasedBy": uid,
            },
        )
        tx.update(req_ref, {"status": "course_ouverte", "courierUid": None, "updatedAt": SERVER_TIMESTAMP})
        tx.set(db.document(f"openCourses/{course_id}"), open_summary(c))
        if clear:
            tx.update(db.document(f"users/{uid}"), clear)
        return c

    c = run(db.transaction())
    _alert_couriers(course_id, c, exclude=uid)
    base = _base(course_id, c)
    send_to_users([c.get("sellerUid")], "courierLeft", {**base, "place": c.get("pickupPlace"), "url": "/"})
    send_to_users([c.get("repairerUid")], "courierLeft", {**base, "place": c.get("dropoffPlace"), "url": f"/demandes/{c.get('requestId')}"})
    return {"ok": True}


@callable_("pushTest")
def push_test(request: Request, data: dict) -> dict:
    """Juste après « Activer » : une notification de test arrive sur le téléphone (preuve que ça marche)."""
    uid = require_uid(request)
    return {"sent": send_to_users([uid], "pushTest", {})}


@callable_("courierSync")
def courier_sync(request: Request, data: dict) -> dict:
    """L'appli du coursier l'appelle quand sa course en mémoire n'est plus à lui ou est finie : on l'efface,
    il retrouve la liste des courses ouvertes (sinon il reste bloqué et ne voit plus rien)."""
    uid = require_uid(request)
    user_ref = db.document(f"users/{uid}")

    @firestore.transactional
    def run(tx):
        courier = (user_ref.get(transaction=tx).to_dict() or {}).get("courier") or {}
        current = courier.get("currentCourseId")
        if not current or _busy_with(tx, uid, current):
            return False
        tx.update(user_ref, {"courier.currentCourseId": DELETE_FIELD})
        return True

    cleared = run(db.transaction())
    if cleared:
        log.info("[courses] course bloquée effacée pour le coursier %s", uid)
    return {"cleared": cleared}


@callable_("confirmPickup")
def confirm_pickup(request: Request, data: dict) -> dict:
    """Le boutiquier confirme avoir remis la pièce au coursier."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        if c.get("sellerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre pièce.")
        if c.get("status") != "prise":
            raise ApiError("failed-precondition", "Aucun coursier en attente.")
        tx.update(ref, {"status": "piece_recuperee", "pickedUpAt": SERVER_TIMESTAMP})
        tx.update(req_ref, {"status": "piece_recuperee", "updatedAt": SERVER_TIMESTAMP})
        return c

    c = run(db.transaction())
    send_to_users([c.get("repairerUid")], "piecePicked", {**_base(course_id, c), "place": c.get("dropoffPlace")})
    return {"ok": True}


@callable_("deliverCourse")
def deliver_course(request: Request, data: dict) -> dict:
    """Le coursier saisit le code donné par le réparateur : livraison + encaissement tracés."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")
    code = data.get("code") if isinstance(data.get("code"), str) else ""

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        code_ref = ref.collection("private").document("code")
        secret = code_ref.get(transaction=tx).to_dict() or {}
        by_seller = c.get("mode") == "seller"
        # Toutes les lectures avant les écritures (règle des transactions Firestore).
        clear = {} if by_seller else _clear_current(tx, uid, course_id)
        if uid != (c.get("sellerUid") if by_seller else c.get("courierUid")):
            raise ApiError("permission-denied", "Ce n’est pas votre course.")
        if c.get("status") != "piece_recuperee":
            raise ApiError("failed-precondition", "La pièce n’est pas encore récupérée.")
        attempts = secret.get("attempts") or 0
        if attempts >= MAX_CODE_ATTEMPTS:
            raise ApiError("resource-exhausted", "Trop d’essais : appelez l’administrateur.")
        if not verify_code(code, course_id, secret.get("hash")):
            tx.update(code_ref, {"attempts": attempts + 1})
            return {"ok": False, "attemptsLeft": MAX_CODE_ATTEMPTS - attempts - 1}, c
        if by_seller:
            # Le boutiquier encaisse lui-même : livrée et payée d'un coup, pas de stats coursier.
            tx.update(ref, {"status": "cloturee", "deliveredAt": SERVER_TIMESTAMP, "paidAt": SERVER_TIMESTAMP, "paymentStatus": "handed_to_seller"})
            tx.update(req_ref, {"status": "cloturee", "updatedAt": SERVER_TIMESTAMP})
            return {"ok": True, "amountToCollect": c.get("amountToCollect"), "fee": 0}, c
        tx.update(ref, {"status": "livree", "deliveredAt": SERVER_TIMESTAMP, "paymentStatus": "collected"})
        tx.update(req_ref, {"status": "livree", "updatedAt": SERVER_TIMESTAMP})
        tx.update(db.document(f"users/{uid}"), {"courier.deliveries": Increment(1), **clear})
        return {"ok": True, "amountToCollect": c.get("amountToCollect"), "fee": c.get("fee")}, c

    result, c = run(db.transaction())
    if not result["ok"]:
        log.warning("[courses] code faux %s, reste %d essai(s)", course_id, result["attemptsLeft"])
        return result
    base = _base(course_id, c)
    send_to_users([c.get("repairerUid")], "delivered", {**base, "amount": c.get("amountToCollect"), "url": f"/demandes/{c.get('requestId')}"})
    if c.get("mode") != "seller":
        send_to_users([c.get("sellerUid")], "delivered", {**base, "amount": c.get("piecePrice"), "url": "/"})
    return result


@callable_("confirmPayment")
def confirm_payment(request: Request, data: dict) -> dict:
    """Le boutiquier confirme avoir reçu l'argent de la pièce : la course est clôturée."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        if c.get("sellerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre vente.")
        if c.get("status") != "livree" or c.get("paymentStatus") != "collected":
            raise ApiError("failed-precondition", "Pas encore livrée.")
        tx.update(ref, {"status": "cloturee", "paymentStatus": "handed_to_seller", "paidAt": SERVER_TIMESTAMP})
        tx.update(req_ref, {"status": "cloturee", "updatedAt": SERVER_TIMESTAMP})
        return c

    c = run(db.transaction())
    send_to_users([c.get("courierUid")], "paid", {**_base(course_id, c), "amount": c.get("fee")})
    return {"ok": True}


@callable_("rateCourier")
def rate_courier(request: Request, data: dict) -> dict:
    """Le réparateur note le coursier (1 à 5 étoiles), une fois par course."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")
    stars = data.get("stars")
    if not is_valid_stars(stars):
        raise ApiError("invalid-argument", "Note de 1 à 5.")
    rating_ref = db.document(f"ratings/{course_id}")

    @firestore.transactional
    def run(tx):
        _, c, _ = _course(tx, course_id)
        existing = rating_ref.get(transaction=tx)
        if c.get("repairerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre course.")
        if c.get("status") not in ("livree", "cloturee"):
            raise ApiError("failed-precondition", "Pas encore livrée.")
        if existing.exists:
            raise ApiError("already-exists", "Déjà notée.")
        courier_ref = db.document(f"users/{c.get('courierUid')}")
        courier = (courier_ref.get(transaction=tx).to_dict() or {}).get("courier") or {}
        rating, count = next_rating(courier.get("rating"), courier.get("ratingCount"), stars)
        tx.set(rating_ref, {"courseId": course_id, "courierUid": c.get("courierUid"), "repairerUid": uid, "stars": stars, "createdAt": SERVER_TIMESTAMP})
        tx.update(courier_ref, {"courier.rating": rating, "courier.ratingCount": count})

    run(db.transaction())
    return {"ok": True}
