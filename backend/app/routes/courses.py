"""Courses : attribution (verrou), remise, livraison par code, encaissement, note (CLAUDE.md §4, §10.3, §11)."""

from fastapi import Request
from google.cloud import firestore

from .. import config
from ..auth import require_uid
from ..errors import ApiError
from ..firebase import DELETE_FIELD, SERVER_TIMESTAMP, Increment, db, log
from ..logic.code import verify_code
from ..logic.rules import MAX_CODE_ATTEMPTS, can_carry, is_valid_stars, next_rating
from ..services.push import send_to_users
from . import callable_
from .util import config_value, get_or_404, require_id


def _course(tx, course_id: str):
    ref = db.document(f"courses/{course_id}")
    snap = get_or_404(ref.get(transaction=tx), "Course")
    return ref, snap.to_dict(), db.document(f"requests/{snap.get('requestId')}")


def _base(course_id: str, c: dict) -> dict:
    return {"courseId": course_id, "requestId": c.get("requestId"), "modelName": c.get("modelName")}


@callable_("claimCourse")
def claim_course(request: Request, data: dict) -> dict:
    """Le premier coursier qui touche « Prendre » a la course : une seule attribution."""
    uid = require_uid(request)
    course_id = require_id(data.get("courseId"), "courseId")
    cap = config_value("newCourierCap", config.NEW_COURIER_CAP)
    user_ref = db.document(f"users/{uid}")

    @firestore.transactional
    def run(tx):
        ref, c, req_ref = _course(tx, course_id)
        user = user_ref.get(transaction=tx).to_dict() or {}
        courier = user.get("courier") or {}
        if user.get("role") != "courier" or courier.get("status") != "active":
            raise ApiError("permission-denied", "Coursier non validé.")
        if not courier.get("available"):
            raise ApiError("failed-precondition", "Passez « Disponible » d’abord.")
        if courier.get("currentCourseId"):
            raise ApiError("failed-precondition", "Vous avez déjà une course.")
        if c.get("status") != "ouverte":
            raise ApiError("already-exists", "Course déjà prise.")
        if not can_carry(courier.get("deliveries") or 0, c.get("amountToCollect") or 0, cap):
            raise ApiError("failed-precondition", "Montant trop élevé pour un nouveau coursier.")
        tx.update(ref, {"courierUid": uid, "courierName": user.get("name"), "status": "prise", "takenAt": SERVER_TIMESTAMP})
        tx.update(req_ref, {"status": "course_prise", "courierUid": uid, "updatedAt": SERVER_TIMESTAMP})
        tx.update(user_ref, {"courier.currentCourseId": course_id})
        tx.delete(db.document(f"openCourses/{course_id}"))
        return c, user.get("name")

    c, name = run(db.transaction())
    base = _base(course_id, c)
    send_to_users(
        [c.get("repairerUid")], "courierComing", {**base, "courierName": name, "place": c.get("dropoffPlace"), "url": f"/demandes/{c.get('requestId')}"}
    )
    send_to_users([c.get("sellerUid")], "courierComing", {**base, "courierName": name, "place": c.get("pickupPlace"), "url": "/"})
    return {"ok": True}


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
        if c.get("courierUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre course.")
        if c.get("status") != "piece_recuperee":
            raise ApiError("failed-precondition", "La pièce n’est pas encore récupérée.")
        attempts = secret.get("attempts") or 0
        if attempts >= MAX_CODE_ATTEMPTS:
            raise ApiError("resource-exhausted", "Trop d’essais : appelez l’administrateur.")
        if not verify_code(code, course_id, secret.get("hash")):
            tx.update(code_ref, {"attempts": attempts + 1})
            return {"ok": False, "attemptsLeft": MAX_CODE_ATTEMPTS - attempts - 1}, c
        tx.update(ref, {"status": "livree", "deliveredAt": SERVER_TIMESTAMP, "paymentStatus": "collected"})
        tx.update(req_ref, {"status": "livree", "updatedAt": SERVER_TIMESTAMP})
        tx.update(db.document(f"users/{uid}"), {"courier.deliveries": Increment(1), "courier.currentCourseId": DELETE_FIELD})
        return {"ok": True, "amountToCollect": c.get("amountToCollect"), "fee": c.get("fee")}, c

    result, c = run(db.transaction())
    if not result["ok"]:
        log.warning("[courses] code faux %s, reste %d essai(s)", course_id, result["attemptsLeft"])
        return result
    base = _base(course_id, c)
    send_to_users([c.get("repairerUid")], "delivered", {**base, "amount": c.get("amountToCollect"), "url": f"/demandes/{c.get('requestId')}"})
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
