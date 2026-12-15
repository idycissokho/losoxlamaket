// Grand pavé numérique (style Wave) : chiffres seulement, pas de clavier système.
// `shuffle` : chiffres mélangés à chaque affichage (code secret : un voisin ne devine pas le code
// en regardant où tombe le doigt).
import { useState } from 'react'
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
  shuffle?: boolean
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']

function shuffled(): string[] {
  const a = [...DIGITS]
  const rnd = new Uint32Array(a.length)
  crypto.getRandomValues(rnd)
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd[i] % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function NumPad({ value, onChange, maxLength, onSubmit, canSubmit, shuffle = false }: Props) {
  // Ordre tiré une fois par affichage du pavé (pas à chaque toucher).
  const [order] = useState(() => (shuffle ? shuffled() : DIGITS))
  const press = (d: string) => {
    if (value.length >= maxLength) return
    void playSound('tap')
    onChange(value + d)
  }
  const keys = order.slice(0, 9)
  const last = order[9]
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
      <motion.button type="button" className="numpad-key" whileTap={{ scale: 0.9 }} transition={spring} onClick={() => press(last)}>
        {last}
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
