// Combien de boutiquiers (ou de coursiers) sont en ligne, en temps réel : icône + point + grand chiffre.
// À zéro : rouge, croix, et la phrase wolof en sous-titre (« Amul boutiquier bu ci ligne »).
import { motion } from 'motion/react'
import { useOnlineCount } from '../lib/presence'
import { p } from '../lib/phrases'
import { AudioHint } from './AudioHint'
import { IconCourier, IconSeller } from './icons'

export function OnlineCount({ role, brandId }: { role: 'seller' | 'courier'; brandId?: string | null }) {
  const n = useOnlineCount(role, brandId)
  if (n === null) return null
  const none = n === 0
  const Icon = role === 'seller' ? IconSeller : IconCourier
  const label = role === 'seller' ? 'Boutiquiers en ligne' : 'Coursiers en ligne'
  return (
    <div className={`online-count${none ? ' is-none' : ''}`} role="status" aria-label={`${label} : ${n}`}>
      <Icon size={30} />
      <span className={`online-dot${none ? '' : ' is-live'}`} aria-hidden="true" />
      <motion.span
        key={n}
        className="online-count-n"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
        {none ? '0' : n}
      </motion.span>
      {none && (
        <span className="online-count-x" aria-hidden="true">
          ✕
        </span>
      )}
      {none && <AudioHint segments={[role === 'seller' ? p('aucun_boutiquier') : p('aucun_coursier')]} />}
    </div>
  )
}
