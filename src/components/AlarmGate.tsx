// « Activer l'alarme » : les navigateurs exigent un toucher avant de jouer un son (§10.4).
import { useState } from 'react'
import { motion } from 'motion/react'
import { announce, unlockAudio } from '../lib/audio'
import { p } from '../lib/phrases'
import { isSoundUnlocked, playSound, unlockSounds } from '../lib/sounds'
import { AudioHint } from './AudioHint'
import { IconBell } from './icons'
import { NotifyButton } from './NotifyButton'

export function AlarmGate() {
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
          setOn(true)
          await playSound('newRequest')
          void announce([p('pare')])
        }}
      >
        <IconBell size={34} /> Alarme
      </motion.button>
      <AudioHint segments={[p('alarme')]} />
    </div>
  )
}
