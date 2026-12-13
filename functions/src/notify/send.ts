// Envoi FCM aux appareils d'utilisateurs ; nettoie les jetons expirés.
import { getMessaging } from 'firebase-admin/messaging'
import { logger } from 'firebase-functions/v2'
import { db } from '../lib/admin.js'
import type { PushMessage } from './messages.js'

const VIBRATE: Record<PushMessage['kind'], number[]> = {
  newRequest: [200, 100, 200, 100, 200],
  offer: [120, 60, 120],
  noStock: [80, 60, 80],
  course: [300, 120, 300],
  courierComing: [120, 60, 120],
  piecePicked: [120, 60, 120],
  delivered: [80, 50, 80, 50, 200],
  paid: [80, 50, 200],
}

export async function sendToUsers(uids: string[], msg: PushMessage): Promise<number> {
  const unique = [...new Set(uids.filter(Boolean))]
  if (!unique.length) return 0
  const snaps = await Promise.all(unique.map((uid) => db.collection(`users/${uid}/tokens`).get()))
  const refs = snaps.flatMap((s) => s.docs)
  const tokens = refs.map((d) => d.id)
  if (!tokens.length) return 0

  // Message « data » uniquement : le service worker construit la notification (icône, vibration, lien).
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: { kind: msg.kind, title: msg.title, body: msg.body, url: msg.url, tag: msg.tag, vibrate: JSON.stringify(VIBRATE[msg.kind]) },
    webpush: { headers: { Urgency: 'high', TTL: '600' } },
    android: { priority: 'high', ttl: 600_000 },
  })
  const dead = res.responses
    .map((r, i) =>
      !r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? '')
        ? refs[i]
        : null,
    )
    .filter((r) => r !== null)
  await Promise.all(dead.map((r) => r.ref.delete()))
  if (res.failureCount) logger.warn(`[push] ${res.failureCount} échec(s), ${dead.length} jeton(s) supprimé(s)`)
  return res.successCount
}
