"""Cycle de vie des demandes et des offres (CLAUDE.md §4, §8, §10.3, §11).
Remplace les déclencheurs Firestore : l'appli appelle requestCreated / offerCreated juste après
avoir écrit le document ; le serveur relit tout et n'agit qu'une fois (idempotent)."""

import time

from fastapi import Request
from google.api_core.exceptions import NotFound
from google.cloud import firestore

from .. import config
from ..auth import require_uid
from ..errors import ApiError
from ..firebase import SERVER_TIMESTAMP, Increment, db, log, ms
from ..logic.code import amount_to_collect, generate_code, hash_code
from ..logic.status import is_expired
from ..services.push import send_to_users, users_where
from . import callable_
from .util import config_value, require_id


@callable_("requestCreated")
def request_created(request: Request, data: dict) -> dict:
    uid = require_uid(request)
    ref = db.document(f"requests/{require_id(data.get('requestId'), 'requestId')}")

    @firestore.transactional
    def run(tx):
        snap = ref.get(transaction=tx)
        if not snap.exists or snap.get("repairerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre demande.")
        if snap.to_dict().get("serverSeen"):
            return None
        tx.update(ref, {"serverSeen": True})
        return snap.to_dict()

    r = run(db.transaction())
    if r is None:
        return {"ok": True}
    # Le modèle monte dans le classement (« les plus demandés d'abord »).
    if isinstance(r.get("modelId"), str):
        try:
            db.document(f"models/{r['modelId']}").update({"requestCount": Increment(1)})
        except NotFound:
            log.warning("[requests] requestCount %s", r["modelId"])
    filters = [("role", "==", "seller")]
    if r.get("brandId") != "other":
        filters.append(("brands", "array_contains", r.get("brandId")))
    send_to_users(
        users_where(*filters),
        "newRequest",
        {"requestId": ref.id, "partId": r.get("partId"), "modelName": r.get("modelName"), "place": r.get("repairerPlace")},
    )
    return {"ok": True}


@callable_("offerCreated")
def offer_created(request: Request, data: dict) -> dict:
    """Réponse d'un boutiquier : première offre « disponible » → « offres_recues »."""
    uid = require_uid(request)
    request_id = require_id(data.get("requestId"), "requestId")
    offer_id = require_id(data.get("offerId"), "offerId")
    req_ref = db.document(f"requests/{request_id}")
    offer_ref = req_ref.collection("offers").document(offer_id)

    @firestore.transactional
    def run(tx):
        req, offer = req_ref.get(transaction=tx), offer_ref.get(transaction=tx)
        if not req.exists or not offer.exists or offer.get("sellerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre offre.")
        o = offer.to_dict()
        if o.get("serverSeen"):
            return None
        update = {}
        # Indicateur du pilote (§12) : temps demande → première réponse.
        if not req.to_dict().get("firstOfferAt"):
            update["firstOfferAt"] = SERVER_TIMESTAMP
        if o.get("available") is True and req.get("status") == "envoyee":
            update.update(status="offres_recues", updatedAt=SERVER_TIMESTAMP)
        if update:
            tx.update(req_ref, update)
        tx.update(offer_ref, {"serverSeen": True})
        return o, req.get("repairerUid")

    res = run(db.transaction())
    if res:
        o, repairer = res
        send_to_users(
            [repairer],
            "offer" if o.get("available") else "noStock",
            {"requestId": request_id, "sellerName": o.get("sellerName"), "price": o.get("price"), "place": o.get("sellerPlace")},
        )
    return {"ok": True}


@callable_("acceptOffer")
def accept_offer(request: Request, data: dict) -> dict:
    """Le réparateur choisit une offre : génère le code de livraison, ouvre la course.
    Le code en clair n'est lisible que par le réparateur (requests/{id}/private/delivery)."""
    uid = require_uid(request)
    request_id = require_id(data.get("requestId"), "requestId")
    offer_id = require_id(data.get("offerId"), "offerId")
    fee = config_value("courseFee", config.DEFAULT_COURSE_FEE)

    req_ref = db.document(f"requests/{request_id}")
    offer_ref = req_ref.collection("offers").document(offer_id)
    course_ref = db.collection("courses").document()
    code = generate_code()

    @firestore.transactional
    def run(tx):
        req, offer = req_ref.get(transaction=tx), offer_ref.get(transaction=tx)
        if not req.exists:
            raise ApiError("not-found", "Demande introuvable.")
        if req.get("repairerUid") != uid:
            raise ApiError("permission-denied", "Ce n’est pas votre demande.")
        r, o = req.to_dict(), (offer.to_dict() if offer.exists else {})
        # Tolère une offre dont l'appel offerCreated s'est perdu (réseau faible).
        if r.get("status") not in ("offres_recues", "envoyee"):
            raise ApiError("failed-precondition", "Offre déjà choisie ou demande fermée.")
        if o.get("available") is not True:
            raise ApiError("failed-precondition", "Offre indisponible.")
        piece_price = float(o.get("price") or 0)
        total = amount_to_collect(piece_price, fee)
        tx.set(
            course_ref,
            {
                "requestId": request_id,
                "offerId": offer_id,
                "sellerUid": o.get("sellerUid"),
                "sellerName": o.get("sellerName"),
                "repairerUid": uid,
                "repairerName": r.get("repairerName"),
                "courierUid": None,
                "pickupPlace": o.get("sellerPlace"),
                "dropoffPlace": r.get("repairerPlace"),
                "partId": r.get("partId"),
                "modelName": r.get("modelName"),
                "status": "ouverte",
                "fee": fee,
                "piecePrice": piece_price,
                "amountToCollect": total,
                "paymentStatus": "pending",
                "createdAt": SERVER_TIMESTAMP,
                "pickedUpAt": None,
                "deliveredAt": None,
            },
        )
        tx.set(req_ref.collection("private").document("delivery"), {"code": code, "courseId": course_ref.id, "createdAt": SERVER_TIMESTAMP})
        # Haché du code : jamais lisible par un client (10 000 codes possibles → force brute triviale sinon).
        tx.set(course_ref.collection("private").document("code"), {"hash": hash_code(code, course_ref.id), "attempts": 0})
        # Résumé visible des coursiers actifs : où récupérer, pas encore où livrer (§10.3).
        tx.set(
            db.document(f"openCourses/{course_ref.id}"),
            {
                "sellerUid": o.get("sellerUid"),
                "sellerName": o.get("sellerName"),
                "pickupPlace": o.get("sellerPlace"),
                "partId": r.get("partId"),
                "fee": fee,
                "amountToCollect": total,
                "createdAt": SERVER_TIMESTAMP,
            },
        )
        update = {
            "status": "course_ouverte",
            "acceptedOfferId": offer_id,
            "acceptedSellerUid": o.get("sellerUid"),
            "courseId": course_ref.id,
            "amountToCollect": total,
            "updatedAt": SERVER_TIMESTAMP,
        }
        if not r.get("firstOfferAt"):
            update["firstOfferAt"] = SERVER_TIMESTAMP
        tx.update(req_ref, update)
        return {"courseId": course_ref.id, "amountToCollect": total, "pickupPlace": o.get("sellerPlace")}

    result = run(db.transaction())
    log.info("[offers] offre acceptée %s/%s → %s", request_id, offer_id, result["courseId"])
    couriers = [
        u
        for u in users_where(("role", "==", "courier"), ("courier.available", "==", True))
        if (db.document(f"users/{u}").get().to_dict() or {}).get("courier", {}).get("status") == "active"
    ]
    send_to_users(couriers, "course", {"courseId": result["courseId"], "fee": fee, "place": result.pop("pickupPlace")})
    return result


def expire_requests() -> dict:
    """Tâche planifiée. Rattrape les offres dont l'appel offerCreated s'est perdu (API endormie,
    réseau faible) : la demande passe en « offres_recues ». Sinon, sans offre depuis
    REQUEST_EXPIRY_MINUTES, elle passe en « expiree »."""
    from google.cloud.firestore_v1.base_query import FieldFilter

    minutes = config.REQUEST_EXPIRY_MINUTES
    now = int(time.time() * 1000)
    q = db.collection("requests").where(filter=FieldFilter("status", "==", "envoyee")).limit(400)
    batch, expired, recovered = db.batch(), 0, 0
    for d in q.stream():
        offers = [o.to_dict() or {} for o in d.reference.collection("offers").stream()]
        if any(o.get("available") is True for o in offers):
            update = {"status": "offres_recues", "updatedAt": SERVER_TIMESTAMP}
            if not (d.to_dict() or {}).get("firstOfferAt"):
                update["firstOfferAt"] = SERVER_TIMESTAMP
            batch.update(d.reference, update)
            recovered += 1
            continue
        created = ms(d.get("createdAt"))
        if created is not None and is_expired("envoyee", created, now, minutes):
            batch.update(d.reference, {"status": "expiree", "updatedAt": SERVER_TIMESTAMP})
            expired += 1
    if expired or recovered:
        batch.commit()
    log.info("[requests] %d expirée(s), %d rattrapée(s)", expired, recovered)
    return {"expired": expired, "recovered": recovered}
