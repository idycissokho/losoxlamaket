// Ouverture : logo or qui se dessine, puis fondu (≤ 1 s, une fois par session).
import { useEffect } from 'react'
import { motion } from 'motion/react'
import { Logo } from '../components/Logo'

export const SPLASH_KEY = 'pv.splash'

export function Splash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(() => {
      sessionStorage.setItem(SPLASH_KEY, '1')
      onDone()
    }, 950)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <motion.div className="splash" exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      <Logo size={120} draw />
      <motion.div
        className="logo-name splash-name"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45, duration: 0.3 }}
      >
        Pièce<span className="gold-text">Vite</span>
      </motion.div>
    </motion.div>
  )
}
