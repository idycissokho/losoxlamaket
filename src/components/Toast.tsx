// Bulle d'erreur en haut de l'écran (« Déjà prise », « Erreur »…) : tant que la voix est retirée
// (VOICE_ENABLED), le bip d'erreur seul ne dit pas ce qui s'est passé. Icône + 1 à 3 mots.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { onToast } from '../lib/audio'
import { IconClose } from './icons'

export function Toast() {
  const [msg, setMsg] = useState<{ text: string; id: number } | null>(null)
  useEffect(() => onToast((text) => setMsg({ text, id: Date.now() })), [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 3500)
    return () => clearTimeout(t)
  }, [msg])
  return (
    <AnimatePresence>
      {msg && (
        <motion.div
          key={msg.id}
          className="toast"
          role="alert"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onClick={() => setMsg(null)}
        >
          <IconClose size={20} />
          <span>{msg.text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
