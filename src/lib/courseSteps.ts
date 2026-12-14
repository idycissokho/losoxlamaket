// Étapes d'une vente (traçabilité), communes au suivi et au détail.
import type { Timestamp } from 'firebase/firestore'
import type { Course, CourseStatus } from './courses'
import type { Role } from './types'

export type CourseLike = Course

export type Step = {
  key: string
  label: string
  at: Timestamp | null | undefined
  icon: 'bell' | 'check' | 'courier' | 'close' | 'seller'
  done: boolean
}

export function fmtTime(t: Timestamp | null | undefined, withDay = true): string {
  if (!t) return ''
  const d = t.toDate()
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return withDay ? `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${hm}` : hm
}

const ORDER: CourseStatus[] = ['a_choisir', 'ouverte', 'sans_coursier', 'prise', 'piece_recuperee', 'livree', 'cloturee']
const reached = (c: CourseLike, s: CourseStatus) => ORDER.indexOf(c.status) >= ORDER.indexOf(s)

export function courseSteps(c: CourseLike): Step[] {
  const bySeller = c.mode === 'seller'
  const steps: Step[] = [
    { key: 'req', label: 'Demandée', at: c.requestedAt, icon: 'bell', done: true },
    { key: 'acc', label: 'Prix accepté', at: c.createdAt, icon: 'check', done: true },
  ]
  if (!bySeller) {
    steps.push({ key: 'open', label: 'Coursier appelé', at: c.openedAt, icon: 'courier', done: !!c.openedAt })
    if (c.status === 'sans_coursier' || c.expiredAt)
      steps.push({ key: 'none', label: 'Aucun coursier', at: c.expiredAt, icon: 'close', done: true })
    steps.push({ key: 'take', label: c.courierName ?? 'Coursier', at: c.takenAt, icon: 'courier', done: !!c.courierUid })
  }
  steps.push(
    {
      key: 'pick',
      label: bySeller ? 'Boutiquier en route' : 'Pièce récupérée',
      at: c.pickedUpAt,
      icon: 'seller',
      done: reached(c, 'piece_recuperee'),
    },
    { key: 'deliv', label: 'Livrée', at: c.deliveredAt, icon: 'check', done: !!c.deliveredAt },
    { key: 'paid', label: 'Argent remis', at: c.paidAt, icon: 'check', done: c.paymentStatus === 'handed_to_seller' },
  )
  return steps
}

/** Groupes par jour pour l'historique : « Aujourd'hui », « Hier », puis la date. */
export function dayLabel(t: Timestamp | null | undefined): { key: string; label: string; phrase: 'aujourdhui' | 'hier' | null } {
  const d = t ? t.toDate() : new Date()
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(new Date()) - start(d)) / 86_400_000)
  const key = String(start(d))
  if (diff === 0) return { key, label: "Aujourd'hui", phrase: 'aujourdhui' }
  if (diff === 1) return { key, label: 'Hier', phrase: 'hier' }
  return { key, label: d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), phrase: null }
}

export function groupByDay<T>(items: T[], at: (x: T) => Timestamp | null | undefined) {
  const groups: { key: string; label: string; phrase: 'aujourdhui' | 'hier' | null; items: T[] }[] = []
  for (const it of items) {
    const g = dayLabel(at(it))
    const last = groups.at(-1)
    if (last?.key === g.key) last.items.push(it)
    else groups.push({ ...g, items: [it] })
  }
  return groups
}

/** Ce que la course représente pour moi : gain du coursier, vente du boutiquier, achat du réparateur. */
export function courseAmount(c: Course, role: Role): { value: number; sign: '+' | '−' } {
  if (role === 'courier') return { value: c.fee, sign: '+' }
  if (role === 'seller') return { value: c.piecePrice, sign: '+' }
  return { value: c.amountToCollect, sign: '−' }
}
