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
  return (
    <motion.button
      type="button"
      className={`brand-badge${selected ? ' is-selected' : ''}`}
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
      <span className="brand-name">{brand.name}</span>
      {selected && (
        <span className="brand-check" aria-hidden="true">
          ✓
        </span>
      )}
    </motion.button>
  )
}
