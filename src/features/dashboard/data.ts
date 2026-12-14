// Données du tableau de bord admin, en direct (onSnapshot) : utilisateurs, demandes, ventes/courses,
// journal des actions. L'admin a le droit de tout lire (règles Firestore). Échelle du pilote :
// quelques centaines de documents, on calcule tout dans le navigateur.
import { useEffect, useMemo, useState } from 'react'
import { collection, limit, orderBy, query, Timestamp, where, type QueryConstraint } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { listenWithRetry } from '../../lib/listen'
import type { Course } from '../../lib/courses'
import type { PartRequest } from '../../lib/requests'
import type { UserProfile } from '../../lib/types'

export type Person = UserProfile & { id: string }
export interface DashEvent {
  id: string
  at: Timestamp | null
  kind: string
  ok: boolean
  actor: { uid: string | null; name: string | null; role: string | null; place: string | null }
  requestId?: string
  courseId?: string
  offerId?: string
  detail?: Record<string, unknown>
  error?: string
}

const DAY = 86_400_000

function useLiveQuery<T>(key: string | null, path: string, constraints: QueryConstraint[]): { rows: T[]; ready: boolean } {
  const [state, setState] = useState<{ key: string | null; rows: T[] }>({ key: null, rows: [] })
  useEffect(() => {
    if (!key) return
    return listenWithRetry(
      query(collection(db, path), ...constraints),
      (snap) => setState({ key, rows: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T) }),
      `[dashboard] ${key}`,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` résume la requête
  }, [key])
  return state.key === key ? { rows: state.rows, ready: true } : { rows: [], ready: false }
}

export function useUsers() {
  return useLiveQuery<Person>('users', 'users', [])
}

/** Fenêtre glissante (jours) ; arrondie à l'heure pour garder la même requête pendant l'heure. */
function since(days: number) {
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000
  return Timestamp.fromMillis(hour - days * DAY)
}

export function useRequests(days: number) {
  const from = since(days)
  return useLiveQuery<PartRequest>(`req:${from.toMillis()}`, 'requests', [
    where('createdAt', '>=', from),
    orderBy('createdAt', 'desc'),
    limit(1000),
  ])
}

export function useCourses(days: number) {
  const from = since(days)
  return useLiveQuery<Course>(`crs:${from.toMillis()}`, 'courses', [
    where('createdAt', '>=', from),
    orderBy('createdAt', 'desc'),
    limit(1000),
  ])
}

export function useEvents(n = 300) {
  return useLiveQuery<DashEvent>(`ev:${n}`, 'events', [orderBy('at', 'desc'), limit(n)])
}

export function useEventsFor(field: 'actor.uid' | 'requestId' | 'courseId', value: string | null | undefined) {
  return useLiveQuery<DashEvent>(value ? `ev:${field}:${value}` : null, 'events', [
    where(field, '==', value ?? ''),
    orderBy('at', 'desc'),
    limit(200),
  ])
}

/** Re-rendu toutes les `ms` (durées « il y a 3 min », en ligne / hors ligne). */
export function useNow(ms = 15_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

// ── Calculs ──────────────────────────────────────────────────────────────
export const msOf = (t: Timestamp | { toMillis: () => number } | null | undefined) => (t ? t.toMillis() : null)

export function startOfDay(t: number, offsetDays = 0) {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime() + offsetDays * DAY
}

export const ONLINE_MS = 4 * 60_000
export function isOnline(u: Person, now: number) {
  const seen = msOf(u.lastSeen)
  return u.online !== false && !!seen && now - seen < ONLINE_MS
}

export const median = (xs: number[]) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export interface DayFigures {
  requests: number
  answered: number
  sales: number
  delivered: number
  money: number
  courierEarnings: number
  noOffer: number
  toFirstOffer: number | null
  toDelivery: number | null
}

/** Chiffres d'une journée [from, from + 1 j). */
export function dayFigures(reqs: PartRequest[], courses: Course[], from: number): DayFigures {
  const to = from + DAY
  const inDay = (t: number | null) => t !== null && t >= from && t < to
  const dayReqs = reqs.filter((r) => inDay(msOf(r.createdAt)))
  const firstOffer = dayReqs
    .map((r) => {
      const f = msOf((r as PartRequest & { firstOfferAt?: Timestamp }).firstOfferAt)
      const c = msOf(r.createdAt)
      return f && c ? f - c : null
    })
    .filter((x): x is number => x !== null)
  const delivered = courses.filter((c) => inDay(msOf(c.deliveredAt)))
  return {
    requests: dayReqs.length,
    answered: firstOffer.length,
    sales: courses.filter((c) => inDay(msOf(c.createdAt))).length,
    delivered: delivered.length,
    money: delivered.reduce((s, c) => s + (c.amountToCollect ?? 0), 0),
    courierEarnings: delivered.filter((c) => c.mode !== 'seller').reduce((s, c) => s + (c.fee ?? 0), 0),
    noOffer: dayReqs.filter((r) => r.status === 'expiree').length,
    toFirstOffer: median(firstOffer),
    toDelivery: median(delivered.map((c) => (msOf(c.deliveredAt) ?? 0) - (msOf(c.createdAt) ?? 0)).filter((x) => x > 0)),
  }
}

/** Demandes par heure (0–23) pour une journée. */
export function perHour(reqs: PartRequest[], from: number) {
  const out = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: 0 }))
  for (const r of reqs) {
    const t = msOf(r.createdAt)
    if (t !== null && t >= from && t < from + DAY) out[new Date(t).getHours()].value++
  }
  return out
}

/** Valeur par jour sur `days` jours (le plus ancien d'abord). */
export function perDay<T>(items: T[], at: (x: T) => number | null, days: number, now: number, weight: (x: T) => number = () => 1) {
  const today = startOfDay(now)
  const out = Array.from({ length: days }, (_, i) => {
    const d = new Date(today - (days - 1 - i) * DAY)
    return { label: d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), value: 0, from: d.getTime() }
  })
  for (const x of items) {
    const t = at(x)
    if (t === null) continue
    const i = Math.floor((t - (today - (days - 1) * DAY)) / DAY)
    if (i >= 0 && i < days) out[i].value += weight(x)
  }
  return out
}

export function useCounts<T>(items: T[], key: (x: T) => string | null | undefined) {
  return useMemo(() => {
    const m = new Map<string, number>()
    for (const x of items) {
      const k = key(x)
      if (k) m.set(k, (m.get(k) ?? 0) + 1)
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1])
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` est une fonction de lecture pure
  }, [items])
}

// ── Mise en forme ────────────────────────────────────────────────────────
export const money = (n: number | null | undefined) => `${Math.round(n ?? 0).toLocaleString('fr-FR')} F`

export function duration(ms: number | null | undefined) {
  if (ms === null || ms === undefined || ms < 0) return '—'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, '0')}`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

export function ago(t: number | null, now: number) {
  if (!t) return 'jamais'
  const d = now - t
  if (d < 60_000) return "à l'instant"
  if (d < 3_600_000) return `il y a ${Math.floor(d / 60_000)} min`
  if (d < DAY) return `il y a ${Math.floor(d / 3_600_000)} h`
  return new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
}

export const clock = (t: number | null) =>
  t ? new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'

export const dateTime = (t: number | null) =>
  t ? new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'

export const ROLE_LABEL: Record<string, string> = {
  repairer: 'Réparateur',
  seller: 'Boutiquier',
  courier: 'Coursier',
  admin: 'Admin',
  system: 'Système',
  visitor: 'Visiteur',
}

/** Export CSV (séparateur « ; » pour Excel en français). */
export function downloadCsv(name: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}
