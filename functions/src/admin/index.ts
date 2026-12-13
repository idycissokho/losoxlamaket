// Indicateurs du pilote pour l'administrateur (§12) et historique des courses (§11).
import { Timestamp } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { db } from '../lib/admin.js'
import { computeStats } from './stats.js'

const ms = (t: unknown) => (t instanceof Timestamp ? t.toMillis() : null)

export const pilotStats = onCall(async (req) => {
  const uid = req.auth?.uid
  if (!uid || (await db.doc(`users/${uid}`).get()).get('role') !== 'admin')
    throw new HttpsError('permission-denied', 'Réservé à l’administrateur.')
  const nDays = Math.min(60, Math.max(1, Number(req.data?.days) || 14))
  const now = Date.now()
  const since = Timestamp.fromMillis(now - nDays * 86_400_000)
  const [reqSnap, courseSnap] = await Promise.all([
    db.collection('requests').where('createdAt', '>=', since).select('createdAt', 'firstOfferAt', 'status').get(),
    db.collection('courses').where('createdAt', '>=', since).orderBy('createdAt', 'desc').get(),
  ])
  const stats = computeStats(
    reqSnap.docs.map((d) => ({
      createdAt: ms(d.get('createdAt')) ?? now,
      firstOfferAt: ms(d.get('firstOfferAt')),
      status: d.get('status'),
    })),
    courseSnap.docs.map((d) => ({
      createdAt: ms(d.get('createdAt')) ?? now,
      deliveredAt: ms(d.get('deliveredAt')),
      courierUid: d.get('courierUid') ?? null,
      courierName: d.get('courierName') ?? null,
      fee: Number(d.get('fee')) || 0,
      status: d.get('status'),
    })),
    nDays,
    now,
  )
  const recentCourses = courseSnap.docs.slice(0, 20).map((d) => ({
    id: d.id,
    status: d.get('status') as string,
    paymentStatus: d.get('paymentStatus') as string,
    courierName: (d.get('courierName') as string | undefined) ?? null,
    sellerName: d.get('sellerName') as string,
    amountToCollect: d.get('amountToCollect') as number,
    createdAt: ms(d.get('createdAt')),
  }))
  return { ...stats, recentCourses }
})
