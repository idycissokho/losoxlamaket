// Lignes d'historique, comme les transactions Wave : icône de la pièce, modèle, trajet, heure,
// montant (vert = gagné, brun = payé) et pastille de statut. Toucher → tout le détail.
import { Link } from 'react-router'
import type { Course } from '../../lib/courses'
import { courseAmount, fmtTime } from '../../lib/courseSteps'
import { PART_LABELS } from '../../lib/parts'
import type { PartRequest } from '../../lib/requests'
import type { Role } from '../../lib/types'
import { CourseStatusPill } from '../CourseTimeline'
import { PartIcon } from '../PartIcon'
import { StatusPill } from '../StatusPill'

const money = (n: number | null | undefined) => (n ?? 0).toLocaleString('fr-FR')

export function CourseRow({ course: c, role }: { course: Course; role: Role }) {
  const { value, sign } = courseAmount(c, role)
  return (
    <Link to={`/courses/${c.id}`} className="tx-row">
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

export function RequestRow({ request: r }: { request: PartRequest }) {
  return (
    <Link to={`/demandes/${r.id}`} className="tx-row">
      <span className="tx-icon">
        <PartIcon part={r.partId} size={28} />
      </span>
      <span className="tx-main">
        <b className="tx-title">{r.modelName}</b>
        <span className="tx-sub">{PART_LABELS[r.partId] ?? r.partId}</span>
        <span className="tx-time">{fmtTime(r.createdAt, false)}</span>
      </span>
      <span className="tx-side">
        {r.amountToCollect ? <b className="tx-amount is-out">−{money(r.amountToCollect)} F</b> : null}
        <StatusPill status={r.status} />
      </span>
    </Link>
  )
}
