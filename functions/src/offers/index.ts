// Offres des boutiquiers et acceptation par le réparateur (CLAUDE.md §4, §10.3, §11).
import { FieldValue } from 'firebase-admin/firestore'
import { defineInt } from 'firebase-functions/params'
import { logger } from 'firebase-functions/v2'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { db } from '../lib/admin.js'
import { amountToCollect, generateCode, hashCode } from './code.js'

/** Frais de course par défaut (F CFA), modifiable dans config/app.courseFee (§11, question ouverte). */
const DEFAULT_COURSE_FEE = defineInt('DEFAULT_COURSE_FEE', { default: 500 })

/** Première offre « disponible » : la demande passe en « offres_recues ». */
export const onOfferCreated = onDocumentCreated('requests/{requestId}/offers/{offerId}', async (event) => {
  const available = event.data?.get('available') === true
  const ref = db.doc(`requests/${event.params.requestId}`)
  await db.runTransaction(async (tx) => {
    const req = await tx.get(ref)
    const update: Record<string, unknown> = {}
    // Indicateur du pilote (§12) : temps demande → première réponse.
    if (!req.get('firstOfferAt')) update.firstOfferAt = FieldValue.serverTimestamp()
    if (available && req.get('status') === 'envoyee')
      Object.assign(update, { status: 'offres_recues', updatedAt: FieldValue.serverTimestamp() })
    if (Object.keys(update).length) tx.update(ref, update)
  })
})

/**
 * Le réparateur choisit une offre : génère le code de livraison, ouvre la course.
 * Le code en clair n'est lisible que par le réparateur (requests/{id}/private/delivery).
 */
export const acceptOffer = onCall(async (req) => {
  const uid = req.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Connexion requise.')
  const { requestId, offerId } = (req.data ?? {}) as { requestId?: unknown; offerId?: unknown }
  if (typeof requestId !== 'string' || typeof offerId !== 'string' || !requestId || !offerId) {
    throw new HttpsError('invalid-argument', 'requestId et offerId requis.')
  }

  const configSnap = await db.doc('config/app').get()
  const fee = typeof configSnap.get('courseFee') === 'number' ? configSnap.get('courseFee') : DEFAULT_COURSE_FEE.value()

  const requestRef = db.doc(`requests/${requestId}`)
  const offerRef = requestRef.collection('offers').doc(offerId)
  const courseRef = db.collection('courses').doc()
  const privateRef = requestRef.collection('private').doc('delivery')
  const code = generateCode()

  const result = await db.runTransaction(async (tx) => {
    const [request, offer] = await Promise.all([tx.get(requestRef), tx.get(offerRef)])
    if (!request.exists) throw new HttpsError('not-found', 'Demande introuvable.')
    if (request.get('repairerUid') !== uid) throw new HttpsError('permission-denied', 'Ce n’est pas votre demande.')
    if (request.get('status') !== 'offres_recues') throw new HttpsError('failed-precondition', 'Offre déjà choisie ou demande fermée.')
    if (!offer.exists || offer.get('available') !== true) throw new HttpsError('failed-precondition', 'Offre indisponible.')

    const piecePrice = Number(offer.get('price')) || 0
    const total = amountToCollect(piecePrice, fee)
    tx.set(courseRef, {
      requestId,
      offerId,
      sellerUid: offer.get('sellerUid'),
      sellerName: offer.get('sellerName'),
      repairerUid: uid,
      repairerName: request.get('repairerName'),
      courierUid: null,
      pickupPlace: offer.get('sellerPlace'),
      dropoffPlace: request.get('repairerPlace'),
      partId: request.get('partId'),
      modelName: request.get('modelName'),
      status: 'ouverte',
      fee,
      piecePrice,
      amountToCollect: total,
      paymentStatus: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      pickedUpAt: null,
      deliveredAt: null,
    })
    tx.set(privateRef, { code, courseId: courseRef.id, createdAt: FieldValue.serverTimestamp() })
    // Haché du code : jamais lisible par un client (10 000 codes possibles → force brute triviale sinon).
    tx.set(courseRef.collection('private').doc('code'), { hash: hashCode(code, courseRef.id), attempts: 0 })
    // Résumé visible des coursiers actifs : où récupérer, pas encore où livrer (§10.3).
    tx.set(db.doc(`openCourses/${courseRef.id}`), {
      sellerUid: offer.get('sellerUid'),
      sellerName: offer.get('sellerName'),
      pickupPlace: offer.get('sellerPlace'),
      partId: request.get('partId'),
      fee,
      amountToCollect: total,
      createdAt: FieldValue.serverTimestamp(),
    })
    tx.update(requestRef, {
      status: 'course_ouverte',
      acceptedOfferId: offerId,
      acceptedSellerUid: offer.get('sellerUid'),
      courseId: courseRef.id,
      amountToCollect: total,
      updatedAt: FieldValue.serverTimestamp(),
    })
    return { courseId: courseRef.id, amountToCollect: total }
  })
  logger.info('[offers] offre acceptée', { requestId, offerId, courseId: result.courseId })
  return result
})
