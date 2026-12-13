// Indicateurs du pilote (CLAUDE.md §12), calcul pur et testé.

export interface RequestRow {
  createdAt: number
  firstOfferAt: number | null
  status: string
}
export interface CourseRow {
  createdAt: number
  deliveredAt: number | null
  courierUid: string | null
  courierName: string | null
  fee: number
  status: string
}

export interface PilotStats {
  days: { day: string; requests: number }[]
  totalRequests: number
  /** minutes, médiane (moins sensible qu'une moyenne aux valeurs extrêmes) et moyenne */
  requestToOffer: { median: number | null; mean: number | null }
  acceptToDelivery: { median: number | null; mean: number | null }
  /** demandes fermées sans aucune réponse / demandes fermées */
  noOfferRate: number | null
  couriers: { uid: string; name: string; deliveries: number; earned: number }[]
}

const MIN = 60_000
const median = (xs: number[]) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10
}
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)

/** Jour au format AAAA-MM-JJ, heure de Dakar (UTC+0). */
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function computeStats(requests: RequestRow[], courses: CourseRow[], nDays: number, now: number): PilotStats {
  const days: PilotStats['days'] = []
  for (let i = nDays - 1; i >= 0; i--) days.push({ day: dayKey(now - i * 86_400_000), requests: 0 })
  const index = new Map(days.map((d, i) => [d.day, i]))
  for (const r of requests) {
    const i = index.get(dayKey(r.createdAt))
    if (i !== undefined) days[i].requests++
  }

  const offerDelays = requests.filter((r) => r.firstOfferAt).map((r) => (r.firstOfferAt! - r.createdAt) / MIN)
  const deliveryDelays = courses.filter((c) => c.deliveredAt).map((c) => (c.deliveredAt! - c.createdAt) / MIN)

  const closed = requests.filter((r) =>
    ['expiree', 'annulee', 'cloturee', 'livree', 'course_ouverte', 'course_prise', 'piece_recuperee'].includes(r.status),
  )
  const noOffer = closed.filter((r) => !r.firstOfferAt)

  const byCourier = new Map<string, { uid: string; name: string; deliveries: number; earned: number }>()
  for (const c of courses) {
    if (!c.courierUid || !c.deliveredAt) continue
    const e = byCourier.get(c.courierUid) ?? { uid: c.courierUid, name: c.courierName ?? '?', deliveries: 0, earned: 0 }
    e.deliveries++
    e.earned += c.fee
    byCourier.set(c.courierUid, e)
  }

  return {
    days,
    totalRequests: requests.length,
    requestToOffer: { median: median(offerDelays), mean: mean(offerDelays) },
    acceptToDelivery: { median: median(deliveryDelays), mean: mean(deliveryDelays) },
    noOfferRate: closed.length ? Math.round((noOffer.length / closed.length) * 1000) / 10 : null,
    couriers: [...byCourier.values()].sort((a, b) => b.deliveries - a.deliveries),
  }
}
