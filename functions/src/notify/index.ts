// Notifications push sur chaque événement du parcours (CLAUDE.md §10.4), même appli fermée.
import { logger } from 'firebase-functions/v2'
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore'
import { db } from '../lib/admin.js'
import { buildMessage } from './messages.js'
import { sendToUsers } from './send.js'

const safe =
  <T extends unknown[]>(name: string, fn: (...a: T) => Promise<unknown>) =>
  async (...a: T) => {
    try {
      await fn(...a)
    } catch (e) {
      // Une notification ratée ne doit jamais casser le parcours.
      logger.error(`[push] ${name}`, e)
    }
  }

/** Nouvelle demande → boutiquiers qui vendent la marque. */
export const pushNewRequest = onDocumentCreated(
  'requests/{id}',
  safe('newRequest', async (event) => {
    const r = event.data?.data()
    if (!r) return
    let q = db.collection('users').where('role', '==', 'seller')
    if (r.brandId !== 'other') q = q.where('brands', 'array-contains', r.brandId)
    const sellers = await q.select().get()
    await sendToUsers(
      sellers.docs.map((d) => d.id),
      buildMessage('newRequest', { requestId: event.params.id, partId: r.partId, modelName: r.modelName, place: r.repairerPlace }),
    )
  }),
)

/** Réponse d'un boutiquier → réparateur. */
export const pushOffer = onDocumentCreated(
  'requests/{requestId}/offers/{offerId}',
  safe('offer', async (event) => {
    const o = event.data?.data()
    if (!o) return
    const req = await db.doc(`requests/${event.params.requestId}`).get()
    const kind = o.available ? 'offer' : 'noStock'
    await sendToUsers(
      [req.get('repairerUid')],
      buildMessage(kind, { requestId: event.params.requestId, sellerName: o.sellerName, price: o.price, place: o.sellerPlace }),
    )
  }),
)

/** Course ouverte → coursiers validés et disponibles. */
export const pushOpenCourse = onDocumentCreated(
  'openCourses/{id}',
  safe('course', async (event) => {
    const c = event.data?.data()
    if (!c) return
    const couriers = await db
      .collection('users')
      .where('role', '==', 'courier')
      .where('courier.available', '==', true)
      .select('courier.status')
      .get()
    const active = couriers.docs.filter((d) => d.get('courier.status') === 'active').map((d) => d.id)
    await sendToUsers(active, buildMessage('course', { courseId: event.params.id, fee: c.fee, place: c.pickupPlace }))
  }),
)

/** Étapes de la course → réparateur et boutiquier. */
export const pushCourseStatus = onDocumentUpdated(
  'courses/{id}',
  safe('courseStatus', async (event) => {
    const before = event.data?.before.data()
    const c = event.data?.after.data()
    if (!before || !c || before.status === c.status) return
    const base = { courseId: event.params.id, requestId: c.requestId, modelName: c.modelName }
    const requestUrl = `/demandes/${c.requestId}`
    if (c.status === 'prise') {
      await sendToUsers(
        [c.repairerUid],
        buildMessage('courierComing', { ...base, courierName: c.courierName, place: c.dropoffPlace, url: requestUrl }),
      )
      await sendToUsers(
        [c.sellerUid],
        buildMessage('courierComing', { ...base, courierName: c.courierName, place: c.pickupPlace, url: '/' }),
      )
    } else if (c.status === 'piece_recuperee') {
      await sendToUsers([c.repairerUid], buildMessage('piecePicked', { ...base, place: c.dropoffPlace }))
    } else if (c.status === 'livree') {
      await sendToUsers([c.repairerUid], buildMessage('delivered', { ...base, amount: c.amountToCollect, url: requestUrl }))
      await sendToUsers([c.sellerUid], buildMessage('delivered', { ...base, amount: c.piecePrice, url: '/' }))
    } else if (c.status === 'cloturee' && c.courierUid) {
      await sendToUsers([c.courierUid], buildMessage('paid', { ...base, amount: c.fee }))
    }
  }),
)
