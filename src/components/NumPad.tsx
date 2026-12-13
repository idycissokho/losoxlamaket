// Grand pavé numérique (style Wave) : chiffres seulement, pas de clavier système.
import { motion } from 'motion/react'
import { spring } from '../motion/variants'
import { playSound } from '../lib/sounds'
import { IconBackspace, IconCheck } from './icons'

interface Props {
  value: string
  onChange: (v: string) => void
  maxLength: number
  onSubmit?: () => void
  canSubmit?: boolean
}

export function NumPad({ value, onChange, maxLength, onSubmit, canSubmit }: Props) {
  const press = (d: string) => {
    if (value.length >= maxLength) return
    void playSound('tap')
    onChange(value + d)
  }
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
  return (
    <div className="numpad" role="group" aria-label="Pavé numérique">
      {keys.map((k) => (
        <motion.button key={k} type="button" className="numpad-key" whileTap={{ scale: 0.9 }} transition={spring} onClick={() => press(k)}>
          {k}
        </motion.button>
      ))}
      <motion.button
        type="button"
        className="numpad-key numpad-del"
        aria-label="Effacer"
        whileTap={{ scale: 0.9 }}
        transition={spring}
        onClick={() => onChange(value.slice(0, -1))}
        disabled={!value}
      >
        <IconBackspace size={30} />
      </motion.button>
      <motion.button type="button" className="numpad-key" whileTap={{ scale: 0.9 }} transition={spring} onClick={() => press('0')}>
        0
      </motion.button>
      {onSubmit ? (
        <motion.button
          type="button"
          className="numpad-key numpad-ok"
          aria-label="Valider"
          whileTap={{ scale: 0.9 }}
          transition={spring}
          onClick={onSubmit}
          disabled={!canSubmit}
        >
          <IconCheck size={32} />
        </motion.button>
      ) : (
        <span />
      )}
    </div>
  )
}
