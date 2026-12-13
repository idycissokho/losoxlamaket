// « Ajouter à l'écran d'accueil » : Android (beforeinstallprompt) ou consigne animée iPhone.
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useInstall } from '../lib/install'
import { announce } from '../lib/audio'
import { p } from '../lib/phrases'
import { playSound } from '../lib/sounds'
import { IconClose, IconInstall, IconPlusSquare, IconShare } from './icons'

export function InstallButton({ compact = false }: { compact?: boolean }) {
  const { mode, install } = useInstall()
  const [showIos, setShowIos] = useState(false)
  if (mode === 'installed' || mode === 'unavailable') return null

  const onClick = async () => {
    if (mode === 'prompt') {
      void announce([p('installer')])
      if (await install()) void playSound('success')
    } else {
      setShowIos(true)
      void announce([p('installer_iphone')])
    }
  }

  return (
    <>
      <motion.button type="button" className={`btn ${compact ? '' : 'btn-wide'} install-btn`} whileTap={{ scale: 0.95 }} onClick={onClick}>
        <IconInstall size={30} className="gold-text" />
        <span>Installer</span>
      </motion.button>
      <AnimatePresence>{showIos && <IosHint onClose={() => setShowIos(false)} />}</AnimatePresence>
    </>
  )
}

export function IosHint({ onClose }: { onClose: () => void }) {
  return (
    <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="sheet card"
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ duration: 0.3 }}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="btn btn-icon sheet-close" aria-label="Fermer" onClick={onClose}>
          <IconClose />
        </button>
        <div className="ios-steps">
          <div className="ios-step">
            <span className="ios-num">1</span>
            <motion.span className="ios-icon" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.2 }}>
              <IconShare size={40} />
            </motion.span>
          </div>
          <div className="ios-step">
            <span className="ios-num">2</span>
            <motion.span
              className="ios-icon"
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ repeat: Infinity, duration: 1.2, delay: 0.6 }}
            >
              <IconPlusSquare size={40} />
            </motion.span>
            <span className="label">Sur l’écran d’accueil</span>
          </div>
        </div>
        {/* Flèche qui pointe vers la barre Safari en bas */}
        <motion.div className="ios-arrow" animate={{ y: [0, 10, 0] }} transition={{ repeat: Infinity, duration: 1 }}>
          ↓
        </motion.div>
      </motion.div>
    </motion.div>
  )
}
