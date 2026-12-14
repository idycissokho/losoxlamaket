// Pastille d'étape : couleur + icône + mot (jamais la couleur seule).
import { IconCheck, IconClose, IconCourier, IconHourglass } from '../../components/icons'
import type { Tx } from './tx'

const ICON = { ok: IconCheck, no: IconClose, move: IconCourier, wait: IconHourglass }

export function Stage({ stage }: { stage: Tx['stage'] }) {
  const Icon = ICON[stage.icon]
  return (
    <span className={`db-pill tone-${stage.tone}`}>
      <Icon size={14} />
      {stage.label}
    </span>
  )
}

export function RoleTag({ role }: { role: string | null | undefined }) {
  const label =
    { repairer: 'Réparateur', seller: 'Boutiquier', courier: 'Coursier', admin: 'Admin', system: 'Système', visitor: 'Visiteur' }[
      role ?? ''
    ] ?? '—'
  return <span className={`db-role role-${role ?? 'none'}`}>{label}</span>
}
