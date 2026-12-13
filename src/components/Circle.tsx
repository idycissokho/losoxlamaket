// Structure en cercle (arène de lutte, CLAUDE.md §7.2) : un bouton central,
// des tuiles en anneau, un anneau de progression or. ≤ 360 px : grille 3×3.
import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { cascade, ringTile } from '../motion/variants'

export interface RingItem {
  id: string
  node: ReactNode
}

interface Props {
  center: ReactNode
  items: RingItem[]
  /** 0 → 1 : étapes franchies (Marque → Modèle → Pièce → Photo → Envoyer) */
  progress?: number
}

export function Circle({ center, items, progress }: Props) {
  const n = Math.max(items.length, 1)
  return (
    <motion.div className="arena" variants={cascade} initial="initial" animate="animate">
      <div className="arena-ring" aria-hidden="true" />
      {progress !== undefined && (
        <svg className="arena-progress" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" className="arena-progress-track" />
          <motion.circle
            cx="50"
            cy="50"
            r="47"
            className="arena-progress-fill"
            initial={false}
            animate={{ pathLength: progress }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </svg>
      )}
      <div className="arena-center">{center}</div>
      {items.map((it, i) => (
        <motion.div key={it.id} className="arena-slot" variants={ringTile} style={{ ['--a' as string]: `${(360 / n) * i - 90}deg` }}>
          <div className="arena-pos">{it.node}</div>
        </motion.div>
      ))}
    </motion.div>
  )
}
