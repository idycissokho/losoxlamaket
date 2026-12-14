// « Activer les notifications » : alerte même appli fermée (FCM). Caché si non pris en charge.
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { useSession } from '../app/session'
import { announce } from '../lib/audio'
import { p } from '../lib/phrases'
import { enablePush, pushState, sendPushTest, type PushState } from '../lib/push'
import { playSound } from '../lib/sounds'
import { AudioHint } from './AudioHint'
import { IconBell, IconCheck } from './icons'

export function NotifyButton() {
  const { user } = useSession()
  const [state, setState] = useState<PushState>('unsupported')
  useEffect(() => {
    void pushState().then(setState)
  }, [])
  if (!user || state === 'unsupported' || state === 'denied') return null
  if (state === 'granted') {
    return (
      <span className="notify-on" aria-label="Notifications activées">
        <IconBell size={22} /> <IconCheck size={18} />
      </span>
    )
  }
  return (
    <div className="notify-row">
      <motion.button
        type="button"
        className="btn btn-primary btn-wide alarm-pulse"
        whileTap={{ scale: 0.95 }}
        onClick={async () => {
          try {
            const next = await enablePush(user.uid)
            setState(next)
            if (next === 'granted') {
              void playSound('success')
              if ((await sendPushTest()) > 0) void announce([p('notif_ok')])
            }
          } catch (e) {
            console.error('[push]', e)
            void announce([p('erreur')], { alarm: 'error' })
          }
        }}
      >
        <IconBell size={26} className="gold-text" /> Notifications
      </motion.button>
      <AudioHint segments={[p('notifications')]} auto={false} />
    </div>
  )
}
