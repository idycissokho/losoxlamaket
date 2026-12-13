// Pastille de statut : couleur + icône + libellé, jamais la couleur seule (§6.5).
import { AnimatePresence, motion } from 'motion/react'
import type { RequestStatus } from '../lib/requests'
import { IconCheck, IconClose, IconCourier, IconHourglass, IconBell, IconSeller } from './icons'

type Meta = { label: string; color: string; Icon: typeof IconCheck }

const STATUS_META: Record<RequestStatus, Meta> = {
  envoyee: { label: 'Envoyée', color: 'var(--wait)', Icon: IconHourglass },
  offres_recues: { label: 'Offres', color: 'var(--wait)', Icon: IconBell },
  offre_acceptee: { label: 'Acceptée', color: 'var(--ok)', Icon: IconCheck },
  course_ouverte: { label: 'Coursier…', color: 'var(--move)', Icon: IconCourier },
  course_prise: { label: 'En route', color: 'var(--move)', Icon: IconCourier },
  piece_recuperee: { label: 'Pièce prise', color: 'var(--move)', Icon: IconSeller },
  livree: { label: 'Livrée', color: 'var(--ok)', Icon: IconCheck },
  cloturee: { label: 'Terminée', color: 'var(--ok)', Icon: IconCheck },
  annulee: { label: 'Annulée', color: 'var(--no)', Icon: IconClose },
  expiree: { label: 'Expirée', color: 'var(--no)', Icon: IconHourglass },
}

export function StatusPill({ status, large = false }: { status: RequestStatus; large?: boolean }) {
  const { label, color, Icon } = STATUS_META[status]
  return (
    <span className={`status-pill${large ? ' is-large' : ''}`} style={{ ['--st' as string]: color }}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={status}
          className="status-pill-inner"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.2 }}
        >
          <Icon size={large ? 22 : 18} />
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
