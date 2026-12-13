// Limite d'appels par utilisateur (ou par IP pour les visiteurs sans compte) :
// protège le quota de l'API de vision.
import { createHash } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { db } from './admin.js'

export async function enforceRateLimit(scope: string, key: string, max: number, windowMs: number): Promise<void> {
  const id = createHash('sha256').update(`${scope}:${key}`).digest('hex').slice(0, 32)
  const ref = db.doc(`rateLimits/${id}`)
  const now = Date.now()
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const d = snap.data() as { start: number; count: number } | undefined
    if (!d || now - d.start > windowMs) {
      tx.set(ref, { start: now, count: 1, scope, updatedAt: FieldValue.serverTimestamp() })
      return
    }
    if (d.count >= max) throw new HttpsError('resource-exhausted', 'Trop de demandes, réessayez plus tard.')
    tx.update(ref, { count: d.count + 1, updatedAt: FieldValue.serverTimestamp() })
  })
}
