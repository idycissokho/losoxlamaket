// Bandeau du bas : texte wolof de l'écran (en grand) + français (en petit).
// RETIRÉ de l'appli (décision du porteur, déc. 2026) : gardé pour la version avec les vraies voix.
// Le haut-parleur lit le texte en wolof (enregistrements uniquement, §6 bis).
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { currentSubtitle, isPlaying, onPlaying, onSubtitle, replay, stop } from '../lib/audio'
import { spring } from '../motion/variants'
import { IconSpeaker } from './icons'

export function SubtitleBar() {
  // useSyncExternalStore : l'écran peut annoncer avant que ce bandeau soit monté.
  const sub = useSyncExternalStore(onSubtitle, currentSubtitle)
  const playing = useSyncExternalStore(onPlaying, isPlaying)
  // Hauteur réelle du bandeau → --subtitle-h : les écrans réservent cette place en bas (pas de bouton caché).
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const root = document.documentElement
    const ro = new ResizeObserver(() => root.style.setProperty('--subtitle-h', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="subtitle-wrap" ref={wrap}>
      <AnimatePresence mode="wait">
        {sub && (
          <motion.div
            key={sub.wo}
            className="subtitle"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
          >
            <motion.button
              type="button"
              className={`subtitle-play${playing ? ' is-playing' : ''}`}
              aria-label={playing ? 'Arrêter' : 'Écouter'}
              aria-pressed={playing}
              whileTap={{ scale: 0.9 }}
              transition={spring}
              onClick={() => (playing ? stop() : replay())}
            >
              <IconSpeaker size={28} />
            </motion.button>
            <div aria-live="polite">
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
