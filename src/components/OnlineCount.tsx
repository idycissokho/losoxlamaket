// Combien de boutiquiers (ou de coursiers) sont en ligne, en temps réel : icône + point + grand chiffre.
// À zéro : rouge, croix, et la phrase wolof en sous-titre (« Amul boutiquier bu ci ligne »).
import { motion } from 'motion/react'
import { useOnlineCount } from '../lib/presence'
import { p } from '../lib/phrases'
import { AudioHint } from './AudioHint'
import { IconCourier, IconRepairer, IconSeller } from './icons'

const ICON = { seller: IconSeller, courier: IconCourier, repairer: IconRepairer }
const LABEL = { seller: 'Boutiquiers en ligne', courier: 'Coursiers en ligne', repairer: 'Réparateurs en ligne' }
const NONE = { seller: 'aucun_boutiquier', courier: 'aucun_coursier', repairer: 'aucun_reparateur' } as const

export function OnlineCount({ role, brandId }: { role: 'seller' | 'courier' | 'repairer'; brandId?: string | null }) {
  const n = useOnlineCount(role, brandId)
  if (n === null) return null
  const none = n === 0
  const Icon = ICON[role]
  const label = LABEL[role]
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
      {none && <AudioHint segments={[p(NONE[role])]} />}
    </div>
  )
}
