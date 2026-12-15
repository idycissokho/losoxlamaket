// Note vocale (≤ 30 s) au lieu du texte : toucher pour commencer, toucher pour arrêter.
import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { startRecording, type ActiveRecording, type Recording } from '../lib/recorder'
import { playSound } from '../lib/sounds'
import { VOICE_ENABLED } from '../lib/features'
import { IconClose, IconMic, IconPlay } from './icons'

const MAX_MS = 30_000

type Props = { value: Recording | null; onChange: (r: Recording | null) => void }

/** Rien tant que la voix est retirée (VOICE_ENABLED). */
export function VoiceNote(props: Props) {
  return VOICE_ENABLED ? <VoiceNoteRecorder {...props} /> : null
}

function VoiceNoteRecorder({ value, onChange }: Props) {
  const [active, setActive] = useState(false)
  const [denied, setDenied] = useState(false)
  const rec = useRef<ActiveRecording | null>(null)

  const toggle = async () => {
    if (rec.current) {
      const r = await rec.current.stop()
      return finish(r)
    }
    try {
      rec.current = await startRecording(MAX_MS)
      setActive(true)
      void playSound('tap')
      rec.current.done.then(finish).catch(() => setActive(false))
    } catch (e) {
      console.error('[voice-note]', e)
      setDenied(true)
      void playSound('error')
    }
  }
  const finish = (r: Recording) => {
    if (!rec.current) return
    rec.current = null
    setActive(false)
    onChange(r)
    void playSound('success')
  }

  return (
    <div className="voice-note">
      <motion.button
        type="button"
        className={`btn btn-icon mic-btn${active ? ' is-recording alarm-pulse' : ''}`}
        aria-label={active ? 'Arrêter' : 'Note vocale'}
        aria-pressed={active}
        whileTap={{ scale: 0.9 }}
        onClick={toggle}
      >
        {active ? <span className="stop-square" aria-hidden="true" /> : <IconMic size={30} />}
      </motion.button>
      {active && (
        <div className="rec-bar" aria-hidden="true">
          <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: MAX_MS / 1000, ease: 'linear' }} />
        </div>
      )}
      {!active && value && (
        <>
          <button type="button" className="btn btn-icon" aria-label="Écouter" onClick={() => void new Audio(value.url).play()}>
            <IconPlay size={26} className="gold-text" />
          </button>
          <button type="button" className="btn btn-icon" aria-label="Supprimer" onClick={() => onChange(null)}>
            <IconClose size={24} />
          </button>
        </>
      )}
      {denied && <span className="label no-text">Micro ✕</span>}
    </div>
  )
}
