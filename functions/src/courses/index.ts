// Courses : attribution (verrou), remise, livraison par code, encaissement, note (CLAUDE.md §4, §10.3, §11).
import { FieldValue, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { defineInt } from 'firebase-functions/params'
import { logger } from 'firebase-functions/v2'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import { db } from '../lib/admin.js'
import { verifyCode } from '../offers/code.js'
import { MAX_CODE_ATTEMPTS, canCarry, isValidStars, nextRating } from './rules.js'

const NEW_COURIER_CAP = defineInt('NEW_COURIER_CAP', { default: 50_000 })

function requireUid(req: CallableRequest): string {
  if (!req.auth?.uid) throw new HttpsError('unauthenticated', 'Connexion requise.')
  return req.auth.uid
}
function requireId(v: unknown, name: string): string {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(v)) throw new HttpsError('invalid-argument', `${name} invalide.`)
  return v
}
async function getCourse(tx: Transaction, courseId: string) {
  const ref = db.doc(`courses/${courseId}`)
  const snap = await tx.get(ref)
  if (!snap.exists) throw new HttpsError('not-found', 'Course introuvable.')
  return { ref, snap, requestRef: db.doc(`requests/${snap.get('requestId')}`) as DocumentReference }
}
const now = () => FieldValue.serverTimestamp()

/** Le premier coursier qui touche « Prendre » a la course : une seule attribution. */
export const claimCourse = onCall(async (req) => {
  const uid = requireUid(req)
  const courseId = requireId(req.data?.courseId, 'courseId')
  const cap = (await db.doc('config/app').get()).get('newCourierCap') ?? NEW_COURIER_CAP.value()
  return db.runTransaction(async (tx) => {
    const userRef = db.doc(`users/${uid}`)
    const [{ ref, snap, requestRef }, user] = await Promise.all([getCourse(tx, courseId), tx.get(userRef)])
    const courier = user.get('courier') as
      { status?: string; available?: boolean; deliveries?: number; currentCourseId?: string } | undefined
    if (user.get('role') !== 'courier' || courier?.status !== 'active') throw new HttpsError('permission-denied', 'Coursier non validé.')
    if (!courier.available) throw new HttpsError('failed-precondition', 'Passez « Disponible » d’abord.')
    if (courier.currentCourseId) throw new HttpsError('failed-precondition', 'Vous avez déjà une course.')
    if (snap.get('status') !== 'ouverte') throw new HttpsError('already-exists', 'Course déjà prise.')
    if (!canCarry(courier.deliveries ?? 0, snap.get('amountToCollect') ?? 0, cap)) {
      throw new HttpsError('failed-precondition', 'Montant trop élevé pour un nouveau coursier.')
    }
    tx.update(ref, { courierUid: uid, courierName: user.get('name'), status: 'prise', takenAt: now() })
    tx.update(requestRef, { status: 'course_prise', courierUid: uid, updatedAt: now() })
    tx.update(userRef, { 'courier.currentCourseId': courseId })
    tx.delete(db.doc(`openCourses/${courseId}`))
    return { ok: true }
  })
})

/** Le boutiquier confirme avoir remis la pièce au coursier. */
export const confirmPickup = onCall(async (req) => {
  const uid = requireUid(req)
  const courseId = requireId(req.data?.courseId, 'courseId')
  return db.runTransaction(async (tx) => {
    const { ref, snap, requestRef } = await getCourse(tx, courseId)
    if (snap.get('sellerUid') !== uid) throw new HttpsError('permission-denied', 'Ce n’est pas votre pièce.')
    if (snap.get('status') !== 'prise') throw new HttpsError('failed-precondition', 'Aucun coursier en attente.')
    tx.update(ref, { status: 'piece_recuperee', pickedUpAt: now() })
    tx.update(requestRef, { status: 'piece_recuperee', updatedAt: now() })
    return { ok: true }
  })
})

/** Le coursier saisit le code donné par le réparateur : livraison + encaissement tracés. */
export const deliverCourse = onCall(async (req) => {
  const uid = requireUid(req)
  const courseId = requireId(req.data?.courseId, 'courseId')
  const code = typeof req.data?.code === 'string' ? req.data.code : ''
  const result = await db.runTransaction(async (tx) => {
    const { ref, snap, requestRef } = await getCourse(tx, courseId)
    const codeRef = ref.collection('private').doc('code')
    const codeSnap = await tx.get(codeRef)
    if (snap.get('courierUid') !== uid) throw new HttpsError('permission-denied', 'Ce n’est pas votre course.')
    if (snap.get('status') !== 'piece_recuperee') throw new HttpsError('failed-precondition', 'La pièce n’est pas encore récupérée.')
    const attempts = (codeSnap.get('attempts') as number | undefined) ?? 0
    if (attempts >= MAX_CODE_ATTEMPTS) throw new HttpsError('resource-exhausted', 'Trop d’essais : appelez l’administrateur.')
    if (!verifyCode(code, courseId, codeSnap.get('hash'))) {
      tx.update(codeRef, { attempts: attempts + 1 })
      return { ok: false as const, attemptsLeft: MAX_CODE_ATTEMPTS - attempts - 1 }
    }
    const userRef = db.doc(`users/${uid}`)
    tx.update(ref, { status: 'livree', deliveredAt: now(), paymentStatus: 'collected' })
    tx.update(requestRef, { status: 'livree', updatedAt: now() })
    tx.update(userRef, { 'courier.deliveries': FieldValue.increment(1), 'courier.currentCourseId': FieldValue.delete() })
    return { ok: true as const, amountToCollect: snap.get('amountToCollect') as number, fee: snap.get('fee') as number }
  })
  if (!result.ok) logger.warn('[courses] code faux', { courseId, attemptsLeft: result.attemptsLeft })
  return result
})

/** Le boutiquier confirme avoir reçu l'argent de la pièce : la course est clôturée. */
export const confirmPayment = onCall(async (req) => {
  const uid = requireUid(req)
  const courseId = requireId(req.data?.courseId, 'courseId')
  return db.runTransaction(async (tx) => {
    const { ref, snap, requestRef } = await getCourse(tx, courseId)
    if (snap.get('sellerUid') !== uid) throw new HttpsError('permission-denied', 'Ce n’est pas votre vente.')
    if (snap.get('status') !== 'livree' || snap.get('paymentStatus') !== 'collected') {
      throw new HttpsError('failed-precondition', 'Pas encore livrée.')
    }
    tx.update(ref, { status: 'cloturee', paymentStatus: 'handed_to_seller', paidAt: now() })
    tx.update(requestRef, { status: 'cloturee', updatedAt: now() })
    return { ok: true }
  })
})

/** Le réparateur note le coursier (1 à 5 étoiles), une fois par course. */
export const rateCourier = onCall(async (req) => {
  const uid = requireUid(req)
  const courseId = requireId(req.data?.courseId, 'courseId')
  const stars = req.data?.stars
  if (!isValidStars(stars)) throw new HttpsError('invalid-argument', 'Note de 1 à 5.')
  return db.runTransaction(async (tx) => {
    const { snap } = await getCourse(tx, courseId)
    const ratingRef = db.doc(`ratings/${courseId}`)
    const existing = await tx.get(ratingRef)
    if (snap.get('repairerUid') !== uid) throw new HttpsError('permission-denied', 'Ce n’est pas votre course.')
    if (!['livree', 'cloturee'].includes(snap.get('status'))) throw new HttpsError('failed-precondition', 'Pas encore livrée.')
    if (existing.exists) throw new HttpsError('already-exists', 'Déjà notée.')
    const courierRef = db.doc(`users/${snap.get('courierUid')}`)
    const courier = await tx.get(courierRef)
    const next = nextRating(courier.get('courier.rating'), courier.get('courier.ratingCount'), stars)
    tx.set(ratingRef, { courseId, courierUid: snap.get('courierUid'), repairerUid: uid, stars, createdAt: now() })
    tx.update(courierRef, { 'courier.rating': next.rating, 'courier.ratingCount': next.ratingCount })
    return { ok: true }
  })
})

/** Administrateur : valider, refuser ou suspendre un coursier (§5.1 Administrateur). */
export const setCourierStatus = onCall(async (req) => {
  const uid = requireUid(req)
  const target = requireId(req.data?.uid, 'uid')
  const status = req.data?.status
  if (!['active', 'suspended', 'refused'].includes(status)) throw new HttpsError('invalid-argument', 'Statut invalide.')
  const admin = await db.doc(`users/${uid}`).get()
  if (admin.get('role') !== 'admin') throw new HttpsError('permission-denied', 'Réservé à l’administrateur.')
  const ref = db.doc(`users/${target}`)
  const user = await ref.get()
  if (user.get('role') !== 'courier') throw new HttpsError('failed-precondition', 'Ce n’est pas un coursier.')
  await ref.update({
    'courier.status': status,
    'courier.available': false,
    // Pièce d'identité vérifiée sans stocker son numéro (§10.3).
    'courier.verifiedBy': admin.get('name') ?? uid,
    'courier.verifiedAt': now(),
  })
  return { ok: true }
})
