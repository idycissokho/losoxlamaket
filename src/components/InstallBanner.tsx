// Bandeau « Installer » sous l'en-tête, sur tous les écrans : un seul toucher.
// Android/Chrome : la fenêtre d'installation du téléphone s'ouvre directement.
// iPhone : pas d'installation automatique possible, la consigne animée s'affiche (Partager → Sur l'écran d'accueil).
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { announce } from '../lib/audio'
import { useInstall } from '../lib/install'
import { p } from '../lib/phrases'
import { playSound } from '../lib/sounds'
import { IconClose, IconInstall } from './icons'
import { IosHint } from './InstallButton'

const HIDE_KEY = 'pv.install.hiddenUntil'
const HIDE_DAYS = 3

export function InstallBanner() {
  const { mode, install } = useInstall()
  const [hidden, setHidden] = useState(() => Number(localStorage.getItem(HIDE_KEY) ?? 0) > Date.now())
  const [showIos, setShowIos] = useState(false)
  const visible = !hidden && (mode === 'prompt' || mode === 'ios')

  const onInstall = async () => {
    void announce([p('installer')], { silent: true })
    if (mode === 'prompt') {
      if (await install()) void playSound('success')
    } else {
      setShowIos(true)
      void announce([p('installer_iphone')], { silent: true })
    }
  }
  const onHide = () => {
    localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_DAYS * 86_400_000))
    setHidden(true)
  }

  return (
    <>
      <AnimatePresence>
        {visible && (
          <motion.div
            className="install-banner"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <motion.button type="button" className="btn btn-primary install-banner-go" whileTap={{ scale: 0.95 }} onClick={onInstall}>
              <IconInstall size={28} />
              <span>Installer</span>
            </motion.button>
            <button type="button" className="btn btn-icon install-banner-hide" aria-label="Plus tard" onClick={onHide}>
              <IconClose size={22} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{showIos && <IosHint onClose={() => setShowIos(false)} />}</AnimatePresence>
    </>
  )
}
