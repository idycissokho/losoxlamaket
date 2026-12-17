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
from ..services.events import record_system
from ..services.push import send_to_users, users_where
from . import callable_
from .courses import available_couriers, open_summary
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
    # Demande aux réparateurs (décision du porteur, déc. 2026) : tous les réparateurs en ligne sauf lui,
    # toutes marques. Sinon, les boutiquiers de la marque.
    peers = r.get("audience") == "repairers"
    if peers:
        targets = [u for u in users_where(("role", "==", "repairer"), online_only=True) if u != uid]
    else:
        filters = [("role", "==", "seller")]
        if r.get("brandId") != "other":
            filters.append(("brands", "array_contains", r.get("brandId")))
        targets = users_where(*filters, online_only=True)
    send_to_users(
        targets,
        "newRequest",
        {
            "requestId": ref.id,
            "partId": r.get("partId"),
            "partName": r.get("partName"),
            "modelName": r.get("modelName"),
            "place": r.get("repairerPlace"),
            "repairerName": r.get("repairerName"),
            "quality": r.get("quality"),
            "audience": r.get("audience"),
        },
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
        return o, req.to_dict()

    res = run(db.transaction())
    if res:
        o, rq = res
        # Prix affiché au réparateur = ce qu'il paiera : pièce seule si le boutiquier apporte, + frais si coursier.
        price = o.get("price") or 0
        if o.get("delivery") == "courier":
            price = amount_to_collect(float(price), config_value("courseFee", config.DEFAULT_COURSE_FEE))
        send_to_users(
            [rq.get("repairerUid")],
            "offer" if o.get("available") else "noStock",
            {
                "requestId": request_id,
                "offerId": o.get("sellerUid"),
                "sellerName": o.get("sellerName"),
                "price": price,
                "place": o.get("sellerPlace"),
                "delivery": o.get("delivery"),
                "partId": rq.get("partId"),
                "partName": rq.get("partName"),
                "fromRepairer": rq.get("audience") == "repairers",
                "modelName": rq.get("modelName"),
            },
        )
    return {"ok": True}


@callable_("acceptOffer")
def accept_offer(request: Request, data: dict) -> dict:
    """Le réparateur choisit une offre : génère le code de livraison et crée la course.
    Personne n'attend : s'il y a des coursiers actifs (appli ouverte), la course leur part tout de suite
    (le boutiquier peut quand même dire « Je livre ») ; sinon elle reste « a_choisir » avec noCourier :
    le boutiquier voit « aucun coursier actif » et livre lui-même (ou, sans choix sous 60 s, courseTick
    alerte les coursiers qui seraient revenus).
    Le code en clair n'est lisible que par le réparateur (requests/{id}/private/delivery)."""
    uid = require_uid(request)
    request_id = require_id(data.get("requestId"), "requestId")
    offer_id = require_id(data.get("offerId"), "offerId")
    # Nouveau client : le boutiquier choisit « Je livre » / « Coursier ». Ancien client (déjà en ligne, sans
    # ce paramètre) : la course part aux coursiers tout de suite, comme avant.
    choice = data.get("flow") == "choice"
    req_ref = db.document(f"requests/{request_id}")
    offer_ref = req_ref.collection("offers").document(offer_id)
    # Choix fait par le boutiquier avec son prix : « seller » (il apporte lui-même) ou « courier ».
    # Offre d'avant ce choix : coursiers actifs → course ouverte tout de suite ; aucun → le boutiquier choisit.
    delivery = (offer_ref.get().to_dict() or {}).get("delivery")
    by_seller = delivery == "seller"
    present = [] if by_seller else available_couriers(present_only=True)
    direct = not by_seller and ((not choice) or delivery == "courier" or bool(present))
    no_courier = not by_seller and not present
    fee = 0 if by_seller else config_value("courseFee", config.DEFAULT_COURSE_FEE)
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
                "partName": r.get("partName"),
                # Vendu par un réparateur (demande « aux réparateurs ») : l'historique et l'admin le disent.
                "audience": r.get("audience") or "sellers",
                "modelName": r.get("modelName"),
                # Historique : ce qui a été vendu et quand c'était demandé.
                "quality": o.get("quality"),
                "requestedAt": r.get("createdAt"),
                "status": "piece_recuperee" if by_seller else "ouverte" if direct else "a_choisir",
                "mode": "seller" if by_seller else "courier" if direct else None,
                "openedAt": SERVER_TIMESTAMP if direct else None,
                "delivery": delivery,
                "noCourier": no_courier,
                "reminders": 0,
                "fee": fee,
                "piecePrice": piece_price,
                "amountToCollect": total,
                "paymentStatus": "pending",
                "createdAt": SERVER_TIMESTAMP,
                "pickedUpAt": SERVER_TIMESTAMP if by_seller else None,
                "deliveredAt": None,
            },
        )
        tx.set(req_ref.collection("private").document("delivery"), {"code": code, "courseId": course_ref.id, "createdAt": SERVER_TIMESTAMP})
        # Haché du code : jamais lisible par un client (10 000 codes possibles → force brute triviale sinon).
        tx.set(course_ref.collection("private").document("code"), {"hash": hash_code(code, course_ref.id), "attempts": 0})
        if direct:
            # Résumé visible des coursiers actifs : où récupérer, pas encore où livrer (§10.3).
            tx.set(
                db.document(f"openCourses/{course_ref.id}"),
                open_summary(
                    {
                        "sellerUid": o.get("sellerUid"),
                        "sellerName": o.get("sellerName"),
                        "pickupPlace": o.get("sellerPlace"),
                        "repairerName": r.get("repairerName"),
                        "dropoffPlace": r.get("repairerPlace"),
                        "modelName": r.get("modelName"),
                        "partId": r.get("partId"),
                        "partName": r.get("partName"),
                        "fee": fee,
                        "amountToCollect": total,
                    }
                ),
            )
        update = {
            "status": "piece_recuperee" if by_seller else "course_ouverte" if direct else "offre_acceptee",
            "noCourier": no_courier,
            "acceptedOfferId": offer_id,
            "acceptedSellerUid": o.get("sellerUid"),
            "courseId": course_ref.id,
            "amountToCollect": total,
            "updatedAt": SERVER_TIMESTAMP,
        }
        if not r.get("firstOfferAt"):
            update["firstOfferAt"] = SERVER_TIMESTAMP
        tx.update(req_ref, update)
        push = {
            "sellerUid": o.get("sellerUid"),
            "partId": r.get("partId"),
            "partName": r.get("partName"),
            "modelName": r.get("modelName"),
            "fee": fee,
            "pickupPlace": o.get("sellerPlace"),
            "dropoffPlace": r.get("repairerPlace"),
            "sellerName": o.get("sellerName"),
            "repairerName": r.get("repairerName"),
            "amount": total,
        }
        return {"courseId": course_ref.id, "amountToCollect": total}, push

    result, push = run(db.transaction())
    log.info("[offers] offre acceptée %s/%s → %s", request_id, offer_id, result["courseId"])
    if by_seller:
        # Il l'a dit avec son prix : il apporte la pièce lui-même, aucun coursier n'est alerté.
        base = {"courseId": result["courseId"], "requestId": request_id, "partId": push["partId"], "partName": push["partName"], "modelName": push["modelName"]}
        send_to_users([push["sellerUid"]], "deliverNow", {**base, "place": push["dropoffPlace"], "repairerName": push["repairerName"]})
        send_to_users([uid], "sellerDelivering", {**base, "sellerName": push["sellerName"], "place": push["pickupPlace"], "amount": result["amountToCollect"]})
        return result
    if choice:
        # Boutiquier : pièce vendue ; « aucun coursier actif » s'il doit livrer lui-même.
        send_to_users(
            [push["sellerUid"]],
            "chooseDelivery",
            {
                "courseId": result["courseId"],
                "requestId": request_id,
                "partId": push["partId"],
                "partName": push["partName"],
                "modelName": push["modelName"],
                "noCourier": no_courier,
            },
        )
    if direct:
        send_to_users(
            available_couriers(),
            "course",
            {
                "courseId": result["courseId"],
                "fee": push["fee"],
                "place": push["pickupPlace"],
                "dropoff": push["dropoffPlace"],
                "partId": push["partId"],
                "partName": push["partName"],
                "modelName": push["modelName"],
                "sellerName": push["sellerName"],
                "repairerName": push["repairerName"],
                "amount": push["amount"],
            },
        )
    return result


def _expire_one(d, now: int, minutes: int, batch) -> str | None:
    """Une demande « envoyee » : offre disponible perdue → « offres_recues » ; trop vieille sans offre →
    « expiree ». Renvoie ce qui a été fait (None : rien)."""
    offers = [o.to_dict() or {} for o in d.reference.collection("offers").stream()]
    if any(o.get("available") is True for o in offers):
        update = {"status": "offres_recues", "updatedAt": SERVER_TIMESTAMP}
        if not (d.to_dict() or {}).get("firstOfferAt"):
            update["firstOfferAt"] = SERVER_TIMESTAMP
        batch.update(d.reference, update)
        return "recovered"
    created = ms(d.get("createdAt"))
    if created is not None and is_expired("envoyee", created, now, minutes):
        batch.update(d.reference, {"status": "expiree", "updatedAt": SERVER_TIMESTAMP})
        record_system("auto_request_expired", requestId=d.id)
        return "expired"
    return None


@callable_("checkRequest")
def check_request(request: Request, data: dict) -> dict:
    """Appelé par l'appli du réparateur quand sa demande attend depuis 3 min : l'expire tout de suite,
    sans attendre la tâche planifiée (toutes les 10 min)."""
    uid = require_uid(request)
    request_id = require_id(data.get("requestId"), "requestId")
    d = db.document(f"requests/{request_id}").get()
    if not d.exists or d.get("repairerUid") != uid:
        raise ApiError("permission-denied", "Ce n’est pas votre demande.")
    if d.get("status") != "envoyee":
        return {"status": d.get("status")}
    batch = db.batch()
    done = _expire_one(d, int(time.time() * 1000), config.REQUEST_EXPIRY_MINUTES, batch)
    if done:
        batch.commit()
    return {"status": {"expired": "expiree", "recovered": "offres_recues"}.get(done or "", "envoyee")}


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
        done = _expire_one(d, now, minutes, batch)
        expired += done == "expired"
        recovered += done == "recovered"
    if expired or recovered:
        batch.commit()
    log.info("[requests] %d expirée(s), %d rattrapée(s)", expired, recovered)
    return {"expired": expired, "recovered": recovered}
