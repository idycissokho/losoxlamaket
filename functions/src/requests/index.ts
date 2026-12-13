// Cycle de vie des demandes : popularité des modèles et expiration (CLAUDE.md §4, §8).
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { defineInt } from 'firebase-functions/params'
import { logger } from 'firebase-functions/v2'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { db } from '../lib/admin.js'
import { isExpired } from './status.js'

/** Délai sans offre avant expiration (configurable, §4). */
const REQUEST_EXPIRY_MINUTES = defineInt('REQUEST_EXPIRY_MINUTES', { default: 20 })

/** Nouvelle demande : le modèle monte dans le classement (tri « les plus demandés d'abord »). */
export const onRequestCreated = onDocumentCreated('requests/{id}', async (event) => {
  const modelId = event.data?.get('modelId')
  if (typeof modelId !== 'string') return
  await db
    .doc(`models/${modelId}`)
    .update({ requestCount: FieldValue.increment(1) })
    .catch((e) => logger.warn('[requests] requestCount', modelId, e))
})

/** Toutes les 5 minutes : les demandes sans offre passent en « expiree ». */
export const expireRequests = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Africa/Dakar' }, async () => {
  const minutes = REQUEST_EXPIRY_MINUTES.value()
  const now = Date.now()
  const cutoff = Timestamp.fromMillis(now - minutes * 60_000)
  const snap = await db.collection('requests').where('status', '==', 'envoyee').where('createdAt', '<=', cutoff).limit(400).get()
  const batch = db.batch()
  let n = 0
  for (const doc of snap.docs) {
    const createdAt = doc.get('createdAt') as Timestamp | undefined
    if (!createdAt || !isExpired(doc.get('status'), createdAt.toMillis(), now, minutes)) continue
    batch.update(doc.ref, { status: 'expiree', updatedAt: FieldValue.serverTimestamp() })
    n++
  }
  if (n) await batch.commit()
  logger.info(`[requests] ${n} demande(s) expirée(s)`)
})
