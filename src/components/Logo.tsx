// Logo PièceVite : cercle or, téléphone + éclair. `draw` : le logo se dessine (ouverture).
import { motion } from 'motion/react'

export function Logo({ size = 48, withName = false, draw = false }: { size?: number; withName?: boolean; draw?: boolean }) {
  const t = (delay: number) => (draw ? { duration: 0.55, delay, ease: 'easeOut' as const } : { duration: 0 })
  const init = draw ? { pathLength: 0, opacity: 0 } : false
  return (
    <span className="logo">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <motion.circle
          cx="24"
          cy="24"
          r="21.5"
          fill="none"
          stroke="var(--gold)"
          strokeWidth="3"
          initial={init}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={t(0)}
        />
        <motion.rect
          x="16"
          y="10"
          width="16"
          height="28"
          rx="3.5"
          fill="none"
          stroke="var(--gold-deep)"
          strokeWidth="2.6"
          initial={init}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={t(0.2)}
        />
        <motion.path
          d="M25.5 15 19 25h5l-1.5 8L29 23h-5z"
          fill="var(--gold)"
          initial={draw ? { opacity: 0, scale: 0.4 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={draw ? { duration: 0.25, delay: 0.6 } : { duration: 0 }}
          style={{ transformOrigin: '24px 24px' }}
        />
      </svg>
      {withName && (
        <span className="logo-name">
          Pièce<span className="gold-text">Vite</span>
        </span>
      )}
    </span>
  )
}
