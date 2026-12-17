// Lignes d'historique, comme les transactions Wave : icône de la pièce, modèle, trajet, heure,
// montant (vert = gagné, brun = payé) et pastille de statut. Toucher → tout le détail.
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import type { Course } from '../../lib/courses'
import { hideItem, setHiddenLocal } from '../../lib/hidden'
import { playSound } from '../../lib/sounds'
import { courseAmount, fmtTime } from '../../lib/courseSteps'
import { partLabel } from '../../lib/parts'
import { CANCELLABLE, cancelRequest, type PartRequest, type RequestStatus } from '../../lib/requests'
import type { Role } from '../../lib/types'
import { CourseStatusPill } from '../CourseTimeline'
import { PartIcon } from '../PartIcon'
import { IconCheck, IconCourier, IconHourglass, IconSeller, IconTrash } from '../icons'
import { RowMenu, type RowAction } from '../RowMenu'
import { StatusPill } from '../StatusPill'

const money = (n: number | null | undefined) => (n ?? 0).toLocaleString('fr-FR')

/** Une course finie pour ce rôle : on peut la retirer de ses écrans (jamais une course en cours). */
function courseFinished(c: Course, role: Role): boolean {
  if (c.paymentStatus === 'handed_to_seller' || c.status === 'cloturee') return true
  // Le coursier a fini à la livraison ; le boutiquier attend encore son argent.
  return role !== 'seller' && c.status === 'livree'
}

/** « Supprimer » : retire la ligne de mes écrans (pas chez les autres). */
function useDeleteAction(id: string, kind: 'request' | 'course', label = 'Supprimer', before?: () => Promise<void>): RowAction[] {
  const { user } = useSession()
  if (!user) return []
  return [
    {
      label,
      danger: true,
      icon: <IconTrash size={20} />,
      run: async () => {
        // La ligne part tout de suite ; si l'annulation échoue, elle revient.
        setHiddenLocal(user.uid, id, true)
        try {
          await before?.()
        } catch (e) {
          setHiddenLocal(user.uid, id, false)
          throw e
        }
        await hideItem(user.uid, id, kind)
        void playSound('tap')
      },
    },
  ]
}

export function CourseRow({ course: c, role, to }: { course: Course; role: Role; to?: string }) {
  const { value, sign } = courseAmount(c, role)
  const del = useDeleteAction(c.id, 'course')
  return (
    <Link to={to ?? `/courses/${c.id}`} className="tx-row">
      <span className="tx-icon">
        <PartIcon part={c.partId} size={28} />
      </span>
      <span className="tx-main">
        <b className="tx-title">{c.modelName}</b>
        <span className="tx-sub">
          {partLabel(c.partId, c.partName)} · {c.audience === 'repairers' ? '🔧' : '🏪'} {c.pickupPlace} → 🔧 {c.dropoffPlace}
        </span>
        <span className="tx-time">{fmtTime(c.createdAt, false)}</span>
      </span>
      <span className="tx-side">
        <b className={`tx-amount ${sign === '+' ? 'is-in' : 'is-out'}`}>
          {sign}
          {money(value)} F
        </b>
        <span className="tx-pill-row">
          <CourseStatusPill status={c.status} />
          {courseFinished(c, role) && <RowMenu actions={del} />}
        </span>
      </span>
    </Link>
  )
}

/** Étape d'une demande en 4 icônes (envoyée → prix → coursier → livrée), comme le suivi d'un transfert. */
const STEP_OF: Partial<Record<RequestStatus, number>> = {
  envoyee: 0,
  offres_recues: 1,
  offre_acceptee: 2,
  course_ouverte: 2,
  course_prise: 2,
  piece_recuperee: 3,
  livree: 4,
  cloturee: 4,
}
const STEPS = [
  { Icon: IconHourglass, label: 'Envoyée' },
  { Icon: IconSeller, label: 'Prix' },
  { Icon: IconCourier, label: 'Coursier' },
  { Icon: IconCheck, label: 'Livrée' },
]

export function RequestSteps({ status }: { status: RequestStatus }) {
  const at = STEP_OF[status] ?? 0
  return (
    <span className="req-steps" aria-label={`Étape ${Math.min(at + 1, 4)} sur 4`}>
      {STEPS.map(({ Icon, label }, i) => (
        <span key={label} className={`req-step${i < at ? ' is-done' : i === at ? ' is-now' : ''}`} title={label}>
          <Icon size={18} />
        </span>
      ))}
    </span>
  )
}

export function RequestRow({
  request: r,
  steps,
  to,
  noAmount,
}: {
  request: PartRequest
  steps?: boolean
  /** Page à ouvrir (par défaut le suivi du réparateur). */
  to?: string
  noAmount?: boolean
}) {
  const { user } = useSession()
  // Menu ⋯ du réparateur : demande encore ouverte → l'annuler et la retirer ; finie → la retirer.
  // Pendant la livraison (prix accepté → livrée), pas de suppression.
  const mine = user?.uid === r.repairerUid
  const open = CANCELLABLE.includes(r.status)
  const finished = ['livree', 'cloturee', 'annulee', 'expiree'].includes(r.status)
  const del = useDeleteAction(r.id, 'request', open ? 'Annuler et supprimer' : 'Supprimer', open ? () => cancelRequest(r.id) : undefined)
  return (
    <Link to={to ?? `/demandes/${r.id}`} className={`tx-row${steps ? ' has-steps' : ''}`}>
      <span className="tx-icon">
        <PartIcon part={r.partId} size={28} />
      </span>
      <span className="tx-main">
        <b className="tx-title">{r.modelName}</b>
        <span className="tx-sub">{partLabel(r.partId, r.partName)}</span>
        <span className="tx-time">{fmtTime(r.createdAt, false)}</span>
      </span>
      <span className="tx-side">
        {r.amountToCollect && !noAmount ? <b className="tx-amount is-out">−{money(r.amountToCollect)} F</b> : null}
        <span className="tx-pill-row">
          <StatusPill status={r.status} />
          {mine && (open || finished) && <RowMenu actions={del} />}
        </span>
      </span>
      {steps && <RequestSteps status={r.status} />}
    </Link>
  )
}
