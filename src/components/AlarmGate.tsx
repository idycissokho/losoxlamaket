// « Alarme » : un seul toucher débloque le son (règle des navigateurs, §10.4) ET active les notifications
// du téléphone (alertes même appli fermée), puis le serveur envoie une notification de test.
import { useState } from 'react'
import { motion } from 'motion/react'
import { useSession } from '../app/session'
import { announce, unlockAudio } from '../lib/audio'
import { p } from '../lib/phrases'
import { enablePush, sendPushTest } from '../lib/push'
import { isSoundUnlocked, playSound, unlockSounds } from '../lib/sounds'
import { AudioHint } from './AudioHint'
import { IconBell } from './icons'
import { NotifyButton } from './NotifyButton'

export function AlarmGate() {
  const { user } = useSession()
  const [on, setOn] = useState(isSoundUnlocked())
  if (on) return <NotifyButton />
  return (
    <div className="card alarm-gate">
      <motion.button
        type="button"
        className="btn btn-primary btn-wide alarm-btn alarm-pulse"
        whileTap={{ scale: 0.95 }}
        onClick={async () => {
          unlockSounds()
          unlockAudio()
          // Demandé tout de suite, pendant le toucher (sinon le navigateur refuse).
          const push = user ? enablePush(user.uid).catch(() => 'default' as const) : null
          setOn(true)
          await playSound('newRequest')
          if ((await push) === 'granted' && (await sendPushTest()) > 0) void announce([p('notif_ok')])
          else void announce([p('pare')])
        }}
      >
        <IconBell size={34} /> Alarme
      </motion.button>
      <AudioHint segments={[p('alarme')]} />
    </div>
  )
}
