// Une « transaction » = une demande + sa vente (course) s'il y en a une. Étape lisible et blocages.
import type { Course } from '../../lib/courses'
import type { PartRequest } from '../../lib/requests'
import { msOf } from './data'
import type { Tone } from './eventText'

export interface Tx {
  id: string
  req: PartRequest
  course: Course | undefined
  at: number
  stage: { label: string; tone: Tone; icon: 'wait' | 'move' | 'ok' | 'no' }
  amount: number
  done: boolean
  stuck: string | null
}

const MIN = 60_000

export function stageOf(req: PartRequest, c: Course | undefined): Tx['stage'] {
  if (req.status === 'annulee') return { label: 'Annulée', tone: 'no', icon: 'no' }
  if (req.status === 'expiree') return { label: 'Sans offre', tone: 'no', icon: 'no' }
  if (!c)
    return req.status === 'offres_recues'
      ? { label: 'Prix reçus', tone: 'wait', icon: 'wait' }
      : { label: 'Attend un prix', tone: 'wait', icon: 'wait' }
  if (c.paymentStatus === 'handed_to_seller') return { label: 'Payée', tone: 'ok', icon: 'ok' }
  switch (c.status) {
    case 'a_choisir':
      return { label: 'Qui livre ?', tone: 'wait', icon: 'wait' }
    case 'ouverte':
      return { label: 'Cherche coursier', tone: 'move', icon: 'move' }
    case 'sans_coursier':
      return { label: 'Aucun coursier', tone: 'no', icon: 'no' }
    case 'prise':
      return { label: c.mode === 'seller' ? 'Boutiquier livre' : 'Coursier en route', tone: 'move', icon: 'move' }
    case 'piece_recuperee':
      return { label: 'Pièce en route', tone: 'move', icon: 'move' }
    case 'livree':
    case 'cloturee':
      return { label: 'Livrée, argent à remettre', tone: 'wait', icon: 'wait' }
  }
  return { label: c.status, tone: 'muted', icon: 'wait' }
}

/** Pourquoi c'est bloqué (null = ça avance normalement). */
export function stuckOf(req: PartRequest, c: Course | undefined, now: number): string | null {
  const age = now - (msOf(req.createdAt) ?? now)
  if (!c) {
    if (['envoyee', 'offres_recues'].includes(req.status) && age > 15 * MIN) return `sans réponse depuis ${Math.round(age / MIN)} min`
    return null
  }
  if (c.paymentStatus === 'handed_to_seller') return null
  if (c.status === 'sans_coursier') return 'aucun coursier, le boutiquier doit choisir'
  if (c.status === 'a_choisir' && now - (msOf(c.createdAt) ?? now) > 5 * MIN) return 'le boutiquier n’a pas choisi qui livre'
  const taken = msOf(c.takenAt)
  if ((c.status === 'prise' || c.status === 'piece_recuperee') && taken && now - taken > 30 * MIN)
    return `en route depuis ${Math.round((now - taken) / MIN)} min`
  const delivered = msOf(c.deliveredAt)
  if ((c.status === 'livree' || c.status === 'cloturee') && delivered && now - delivered > 2 * 60 * MIN)
    return 'argent pas encore remis au boutiquier'
  return null
}

export function buildTx(requests: PartRequest[], byRequest: Map<string, Course>, now: number): Tx[] {
  return requests.map((req) => {
    const course = byRequest.get(req.id)
    const stage = stageOf(req, course)
    return {
      id: req.id,
      req,
      course,
      at: msOf(req.createdAt) ?? 0,
      stage,
      amount: course?.amountToCollect ?? req.amountToCollect ?? 0,
      done: ['annulee', 'expiree'].includes(req.status) || course?.paymentStatus === 'handed_to_seller',
      stuck: stuckOf(req, course, now),
    }
  })
}
