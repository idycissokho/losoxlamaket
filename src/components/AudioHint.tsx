// Bouton haut-parleur : rejoue la consigne wolof de l'écran.
// À l'arrivée sur l'écran, la consigne s'affiche en bas (texte wolof) sans parler ;
// elle est lue quand on touche un haut-parleur.
import { useEffect } from 'react'
import { motion } from 'motion/react'
import { announce, type Segment } from '../lib/audio'
import { spring } from '../motion/variants'
import { IconSpeaker } from './icons'

export function AudioHint({ segments, auto = true }: { segments: Segment[]; auto?: boolean }) {
  const sig = JSON.stringify(segments)
  useEffect(() => {
    if (auto) void announce(JSON.parse(sig), { silent: true })
  }, [sig, auto])
  return (
    <motion.button
      type="button"
      className="btn btn-icon audio-hint"
      aria-label="Écouter la consigne"
      whileTap={{ scale: 0.9 }}
      transition={spring}
      onClick={() => announce(segments, { force: true })}
    >
      <IconSpeaker size={28} />
    </motion.button>
  )
}
