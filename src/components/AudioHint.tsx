// Bouton haut-parleur : rejoue la consigne wolof de l'écran.
// La consigne est jouée automatiquement à l'arrivée sur l'écran (si la voix est activée).
import { useEffect } from 'react'
import { motion } from 'motion/react'
import { announce, type Segment } from '../lib/audio'
import { spring } from '../motion/variants'
import { IconSpeaker } from './icons'

export function AudioHint({ segments, auto = true }: { segments: Segment[]; auto?: boolean }) {
  const sig = JSON.stringify(segments)
  useEffect(() => {
    if (auto) void announce(JSON.parse(sig))
  }, [sig, auto])
  return (
    <motion.button
      type="button"
      className="btn btn-icon audio-hint"
      aria-label="Écouter la consigne"
      whileTap={{ scale: 0.9 }}
      transition={spring}
      onClick={() => announce(segments)}
    >
      <IconSpeaker size={28} />
    </motion.button>
  )
}
