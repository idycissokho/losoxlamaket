// Le journal en phrases : « Awa Fall (Boutiquier, place 12) a proposé 8 000 F, original, je livre ».
import { partLabel } from '../../lib/parts'
import type { DashEvent } from './data'
import { money } from './data'

export type Tone = 'ok' | 'no' | 'wait' | 'move' | 'gold' | 'muted'

const STATUS_FR: Record<string, string> = { active: 'actif', suspended: 'suspendu', refused: 'refusé', pending: 'en attente' }
const ERR_FR: Record<string, string> = {
  'invalid-argument': 'données invalides',
  'permission-denied': 'refusé',
  'failed-precondition': 'plus possible',
  'not-found': 'introuvable',
  'resource-exhausted': 'trop de tentatives',
  unauthenticated: 'non connecté',
  'already-exists': 'déjà pris',
  internal: 'erreur serveur',
}

/** Ce que la demande liée ajoute à la phrase (« Écran iPhone XR »). */
export type RequestHint = { partId?: string; partName?: string | null; modelName?: string } | undefined

export function eventText(e: DashEvent, req: RequestHint): { text: string; tone: Tone } {
  const d = (e.detail ?? {}) as Record<string, unknown>
  const what = req ? [partLabel(req.partId, req.partName), req.modelName].filter(Boolean).join(' ') : ''
  const on = what ? ` · ${what}` : ''
  if (!e.ok) {
    if (e.kind === 'pinLogin' || e.kind === 'testLogin') return { text: `code faux ou bloqué (${String(d.phone ?? '')})`, tone: 'no' }
    if (e.kind === 'pinRegister') return { text: `création du code refusée (${String(d.phone ?? '')})`, tone: 'no' }
    return { text: `${e.kind} : ${ERR_FR[e.error ?? ''] ?? e.error ?? 'erreur'}${on}`, tone: 'no' }
  }
  switch (e.kind) {
    case 'requestCreated':
      return { text: `a demandé une pièce${on}`, tone: 'wait' }
    case 'offerCreated':
      if (d.available === false) return { text: `pas en stock${on}`, tone: 'muted' }
      return {
        text: `a proposé ${money(d.price as number)}${d.quality ? `, ${d.quality}` : ''}${d.delivery === 'seller' ? ', je livre' : d.delivery === 'courier' ? ', coursier' : ''}${on}`,
        tone: 'gold',
      }
    case 'acceptOffer':
      return { text: `a accepté une offre · ${money(d.amount as number)}${on}`, tone: 'ok' }
    case 'callCourier':
      return { text: `a appelé un coursier${on}`, tone: 'move' }
    case 'sellerDelivers':
      return { text: `livre lui-même${on}`, tone: 'move' }
    case 'claimCourse':
      return { text: `a pris la course${on}`, tone: 'move' }
    case 'releaseCourse':
      return { text: `a abandonné la course${on}`, tone: 'no' }
    case 'confirmPickup':
      return { text: `a récupéré la pièce${on}`, tone: 'move' }
    case 'deliverCourse':
      return d.codeOk
        ? { text: `a livré, code bon · ${money(d.amount as number)} encaissés${on}`, tone: 'ok' }
        : {
            text: `code faux${d.attemptsLeft !== undefined && d.attemptsLeft !== null ? ` (${String(d.attemptsLeft)} essais restants)` : ''}${on}`,
            tone: 'no',
          }
    case 'confirmPayment':
      return { text: `a reçu l'argent${on}`, tone: 'ok' }
    case 'rateCourier':
      return { text: `a noté le coursier ${'★'.repeat(Number(d.stars) || 0)}${on}`, tone: 'gold' }
    case 'setCourierStatus':
      return { text: `a mis un coursier ${STATUS_FR[String(d.status)] ?? String(d.status)}`, tone: 'gold' }
    case 'identifyPhone':
      return { text: `a photographié un téléphone${d.modelId ? ` → ${String(d.modelId)}` : ''}`, tone: 'muted' }
    case 'confirmIdentification':
      return { text: "a confirmé l'identification", tone: 'muted' }
    case 'testLogin':
    case 'pinLogin':
      return { text: `s’est connecté${d.phone ? ` (${String(d.phone)})` : ''}`, tone: 'muted' }
    case 'pinRegister':
      return { text: `a créé son code secret${d.phone ? ` (${String(d.phone)})` : ''}`, tone: 'gold' }
    case 'adminWipe':
      return { text: 'a tout effacé (utilisateurs et données)', tone: 'no' }
    case 'adminResetPin':
      return { text: 'a effacé le code secret d’un utilisateur', tone: 'gold' }
    case 'pushTest':
      return { text: "a activé l'alarme", tone: 'muted' }
    case 'courseTick':
    case 'auto_open':
      if (e.kind === 'auto_open' || d.action === 'open') return { text: `course envoyée aux coursiers${on}`, tone: 'move' }
      if (d.action === 'remind') return { text: `relance : aucun coursier n’a pris${on}`, tone: 'wait' }
      if (d.action === 'expire') return { text: `aucun coursier en 2 min${on}`, tone: 'no' }
      return { text: `course : ${String(d.action)}${on}`, tone: 'muted' }
    case 'auto_remind':
      return { text: `relance : aucun coursier n’a pris${on}`, tone: 'wait' }
    case 'auto_expire':
      return { text: `aucun coursier en 2 min${on}`, tone: 'no' }
    case 'auto_request_expired':
      return { text: `demande expirée sans offre${on}`, tone: 'no' }
    case 'courierSync':
      return { text: 'course effacée de son écran (plus à lui)', tone: 'muted' }
    case 'sweepOpenCourses':
      return { text: `${String(d.removed)} carte(s) de course expirée(s) retirée(s)`, tone: 'muted' }
    default:
      return { text: `${e.kind}${on}`, tone: 'muted' }
  }
}
