// Note en étoiles (1 à 5), en icônes : un toucher suffit.
import { motion } from 'motion/react'
import { spring } from '../motion/variants'

export function Stars({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="stars" role="radiogroup" aria-label="Note">
      {[1, 2, 3, 4, 5].map((n) => (
        <motion.button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}`}
          className={`star${n <= value ? ' is-on' : ''}`}
          whileTap={{ scale: 0.8 }}
          animate={n <= value ? { scale: [1, 1.25, 1] } : { scale: 1 }}
          transition={spring}
          disabled={disabled}
          onClick={() => onChange(n)}
        >
          ★
        </motion.button>
      ))}
    </div>
  )
}
