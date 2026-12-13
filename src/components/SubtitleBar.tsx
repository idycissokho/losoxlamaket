// Sous-titre de l'annonce en cours : wolof en grand, français en petit.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { onSubtitle, type Subtitle } from '../lib/audio'
import { IconSpeaker } from './icons'

export function SubtitleBar() {
  const [sub, setSub] = useState<Subtitle | null>(null)
  useEffect(() => onSubtitle(setSub), [])
  return (
    <div className="subtitle-wrap" aria-live="polite">
      <AnimatePresence>
        {sub && (
          <motion.div
            key={sub.wo}
            className="subtitle"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
          >
            <IconSpeaker size={22} className="gold-text" />
            <div>
              <div className="subtitle-wo" lang="wo">
                {sub.wo}
              </div>
              <div className="subtitle-fr" lang="fr">
                {sub.fr}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
