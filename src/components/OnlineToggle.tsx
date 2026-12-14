// Bouton de l'en-tête : « En ligne » (point vert qui respire) / « Hors ligne » (point gris).
// Boutiquier et coursier le touchent pour changer ; pour les autres, il montre le réseau.
import { motion } from 'motion/react'
import { useSession } from '../app/session'
import { announce } from '../lib/audio'
import { p } from '../lib/phrases'
import { canToggle, isOnline, setOnline, useNetwork } from '../lib/presence'
import { playSound } from '../lib/sounds'
import { spring } from '../motion/variants'

export function OnlineToggle() {
  const { user, profile } = useSession()
  const network = useNetwork()
  const toggleable = !!(user && profile && canToggle(profile))
  const chosen = profile ? isOnline(profile) : true
  const on = network && chosen
  const label = !network ? 'Pas de réseau' : on ? 'En ligne' : 'Hors ligne'

  const toggle = async () => {
    if (!user || !profile || !network) return void announce([p('hors_ligne')], { force: true })
    if (!toggleable) return void announce([p('en_ligne')], { force: true })
    const next = !chosen
    await setOnline(user.uid, profile, next)
    void playSound(next ? 'success' : 'tap')
    void announce([next ? p('en_ligne') : p('pas_en_ligne')])
  }

  return (
    <motion.button
      type="button"
      className={`online-toggle ${on ? 'is-on' : network ? 'is-off' : 'is-nonet'}`}
      aria-pressed={toggleable ? on : undefined}
      aria-label={label}
      whileTap={{ scale: 0.94 }}
      transition={spring}
      onClick={toggle}
    >
      <span className="online-dot" aria-hidden="true" />
      <span className="online-label">{label}</span>
    </motion.button>
  )
}
