// Grille de services, comme l'accueil d'Orange Money : tuiles blanches arrondies, icône colorée dans
// un carré pâle, un mot dessous. La première tuile peut être « principale » (or, deux colonnes).
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { playSound } from '../../lib/sounds'
import { spring } from '../../motion/variants'

export interface Service {
  label: string
  icon: ReactNode
  to?: string
  onClick?: () => void
  tone?: 'gold' | 'move' | 'ok' | 'wait' | 'no'
  main?: boolean
  badge?: number
}

export function Services({ items }: { items: Service[] }) {
  return (
    <nav className="services" aria-label="Services">
      {items.map((s) => {
        const inner = (
          <>
            <span className="svc-icon">
              {s.icon}
              {!!s.badge && <span className="svc-badge">{s.badge}</span>}
            </span>
            <span className="svc-label">{s.label}</span>
          </>
        )
        const cls = `svc tone-${s.tone ?? 'gold'}${s.main ? ' is-main' : ''}`
        return (
          <motion.div key={s.label} className={s.main ? 'svc-cell is-main' : 'svc-cell'} whileTap={{ scale: 0.94 }} transition={spring}>
            {s.to ? (
              <Link to={s.to} className={cls} onClick={() => void playSound('tap')}>
                {inner}
              </Link>
            ) : (
              <button
                type="button"
                className={cls}
                onClick={() => {
                  void playSound('tap')
                  s.onClick?.()
                }}
              >
                {inner}
              </button>
            )}
          </motion.div>
        )
      })}
    </nav>
  )
}

/** Fait défiler jusqu'à une section de l'accueil (tuiles « Demandes », « Courses »). */
export function scrollToId(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}
