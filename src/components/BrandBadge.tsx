// Marque : nom dans un cercle de couleur + silhouette de téléphone (pas de logo officiel, §7.3).
import { motion } from 'motion/react'
import { spring } from '../motion/variants'

export interface Brand {
  id: string
  name: string
  color: string
  order?: number
}

interface Props {
  brand: Brand
  selected?: boolean
  onClick?: () => void
  size?: number
}

export function BrandBadge({ brand, selected, onClick, size = 72 }: Props) {
  // Petit format (en-tête) : l'initiale seule, le nom complet reste dans aria-label.
  const compact = size < 56
  return (
    <motion.button
      type="button"
      className={`brand-badge${selected ? ' is-selected' : ''}${compact ? ' is-compact' : ''}${!compact && brand.name.length > 6 ? ' is-long' : ''}`}
      onClick={onClick}
      whileTap={{ scale: 0.94 }}
      transition={spring}
      aria-pressed={selected}
      aria-label={brand.name}
      style={{ ['--brand' as string]: brand.color, width: size, height: size }}
    >
      <svg className="brand-phone" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="7" y="2.5" width="10" height="19" rx="2.4" />
      </svg>
      <span className="brand-name">{compact ? brand.name.slice(0, 1) : brand.name}</span>
      {selected && (
        <span className="brand-check" aria-hidden="true">
          ✓
        </span>
      )}
    </motion.button>
  )
}
