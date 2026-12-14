// Lignes d'historique, comme les transactions Wave : icône de la pièce, modèle, trajet, heure,
// montant (vert = gagné, brun = payé) et pastille de statut. Toucher → tout le détail.
import { Link } from 'react-router'
import type { Course } from '../../lib/courses'
import { courseAmount, fmtTime } from '../../lib/courseSteps'
import { PART_LABELS } from '../../lib/parts'
import type { PartRequest, RequestStatus } from '../../lib/requests'
import type { Role } from '../../lib/types'
import { CourseStatusPill } from '../CourseTimeline'
import { PartIcon } from '../PartIcon'
import { IconCheck, IconCourier, IconHourglass, IconSeller } from '../icons'
import { StatusPill } from '../StatusPill'

const money = (n: number | null | undefined) => (n ?? 0).toLocaleString('fr-FR')

export function CourseRow({ course: c, role, to }: { course: Course; role: Role; to?: string }) {
  const { value, sign } = courseAmount(c, role)
  return (
    <Link to={to ?? `/courses/${c.id}`} className="tx-row">
      <span className="tx-icon">
        <PartIcon part={c.partId} size={28} />
      </span>
      <span className="tx-main">
        <b className="tx-title">{c.modelName}</b>
        <span className="tx-sub">
          {PART_LABELS[c.partId] ?? c.partId} · 🏪 {c.pickupPlace} → 🔧 {c.dropoffPlace}
        </span>
        <span className="tx-time">{fmtTime(c.createdAt, false)}</span>
      </span>
      <span className="tx-side">
        <b className={`tx-amount ${sign === '+' ? 'is-in' : 'is-out'}`}>
          {sign}
          {money(value)} F
        </b>
        <CourseStatusPill status={c.status} />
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
  return (
    <Link to={to ?? `/demandes/${r.id}`} className={`tx-row${steps ? ' has-steps' : ''}`}>
      <span className="tx-icon">
        <PartIcon part={r.partId} size={28} />
      </span>
      <span className="tx-main">
        <b className="tx-title">{r.modelName}</b>
        <span className="tx-sub">{PART_LABELS[r.partId] ?? r.partId}</span>
        <span className="tx-time">{fmtTime(r.createdAt, false)}</span>
      </span>
      <span className="tx-side">
        {r.amountToCollect && !noAmount ? <b className="tx-amount is-out">−{money(r.amountToCollect)} F</b> : null}
        <StatusPill status={r.status} />
      </span>
      {steps && <RequestSteps status={r.status} />}
    </Link>
  )
}
