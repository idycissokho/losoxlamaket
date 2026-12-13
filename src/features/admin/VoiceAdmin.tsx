// Écran admin « Voix » (CLAUDE.md §6 bis) : chaque clé, son texte wolof (modifiable, à valider par un
// locuteur du marché), écouter, enregistrer/remplacer au micro (≤ 4 s). Puis `npm run voix:pull`.
import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { ref, uploadBytes } from 'firebase/storage'
import { useSession } from '../../app/session'
import { announce, forgetRemote } from '../../lib/audio'
import { db, storage } from '../../lib/firebase'
import { PHRASES, type PhraseKey } from '../../lib/phrases'
import { startRecording, type ActiveRecording } from '../../lib/recorder'
import { playSound } from '../../lib/sounds'
import { Header } from '../../components/Header'
import { IconCheck, IconMic, IconSpeaker } from '../../components/icons'
import './admin.css'

interface VoiceDoc {
  wo: string
  validated: boolean
  recordedAt?: unknown
}

const MAX_MS = 4000
type Filter = 'todo' | 'all'

export function VoiceAdmin() {
  const [docs, setDocs] = useState<Record<string, VoiceDoc>>({})
  const [filter, setFilter] = useState<Filter>('todo')
  useEffect(
    () =>
      onSnapshot(collection(db, 'voice'), (snap) => {
        const next: Record<string, VoiceDoc> = {}
        snap.forEach((d) => (next[d.id] = d.data() as VoiceDoc))
        setDocs(next)
      }),
    [],
  )
  const keys = useMemo(() => Object.keys(PHRASES) as PhraseKey[], [])
  const done = keys.filter((k) => docs[k]?.recordedAt && docs[k]?.validated).length
  const shown = filter === 'all' ? keys : keys.filter((k) => !(docs[k]?.recordedAt && docs[k]?.validated))

  return (
    <>
      <Header back="/" />
      <main className="screen">
        <div className="step-head">
          <IconMic size={32} className="gold-text" />
          <h1 className="title">Voix</h1>
          <span className="voice-progress">
            {done}/{keys.length}
          </span>
        </div>
        <div className="voice-bar" aria-hidden="true">
          <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: done / keys.length }} transition={{ duration: 0.4 }} />
        </div>
        <div className="voice-filter" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'todo'}
            className={`btn${filter === 'todo' ? ' btn-primary' : ''}`}
            onClick={() => setFilter('todo')}
          >
            À faire
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`btn${filter === 'all' ? ' btn-primary' : ''}`}
            onClick={() => setFilter('all')}
          >
            Tout
          </button>
        </div>
        <ul className="voice-list">
          {shown.map((k) => (
            <VoiceRow key={k} phraseKey={k} doc={docs[k]} />
          ))}
        </ul>
      </main>
    </>
  )
}

function VoiceRow({ phraseKey, doc: d }: { phraseKey: PhraseKey; doc?: VoiceDoc }) {
  const { user } = useSession()
  const base = PHRASES[phraseKey]
  const [wo, setWo] = useState(d?.wo ?? base.wo)
  const [validated, setValidated] = useState(d?.validated ?? base.validated)
  const [rec, setRec] = useState<ActiveRecording | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = wo !== (d?.wo ?? base.wo) || validated !== (d?.validated ?? base.validated)

  const save = async (extra: Record<string, unknown> = {}) => {
    setSaving(true)
    try {
      await setDoc(
        doc(db, 'voice', phraseKey),
        { wo: wo.trim(), validated, updatedAt: serverTimestamp(), updatedBy: user?.uid ?? '', ...extra },
        { merge: true },
      )
      void playSound('success')
    } catch (e) {
      console.error('[voix] enregistrement', e)
      void playSound('error')
    } finally {
      setSaving(false)
    }
  }

  const record = async () => {
    if (rec) {
      await rec.stop()
      return
    }
    try {
      const active = await startRecording(MAX_MS)
      setRec(active)
      const r = await active.done
      setRec(null)
      const contentType = r.blob.type || 'audio/webm'
      await uploadBytes(ref(storage, `audio/wo/${phraseKey}`), r.blob, { contentType })
      await forgetRemote(`audio/wo/${phraseKey}`)
      await save({ recordedAt: serverTimestamp(), contentType })
    } catch (e) {
      console.error('[voix] micro', e)
      setRec(null)
      void playSound('error')
    }
  }

  return (
    <li className={`card voice-row${d?.recordedAt ? ' is-recorded' : ''}${validated ? ' is-validated' : ''}`}>
      <div className="voice-key">
        <code>{phraseKey}</code>
        <span className="label">{base.fr}</span>
      </div>
      <input
        className="field"
        lang="wo"
        value={wo}
        onChange={(e) => setWo(e.target.value)}
        aria-label={`Texte wolof ${phraseKey}`}
        maxLength={200}
      />
      <div className="voice-actions">
        <button type="button" className="btn btn-icon" aria-label="Écouter" onClick={() => announce([phraseKey])}>
          <IconSpeaker size={24} className="gold-text" />
        </button>
        <motion.button
          type="button"
          className={`btn btn-icon mic-btn${rec ? ' is-recording alarm-pulse' : ''}`}
          aria-label={rec ? 'Arrêter' : 'Enregistrer'}
          whileTap={{ scale: 0.9 }}
          onClick={record}
          disabled={saving}
        >
          {rec ? <span className="stop-square" /> : <IconMic size={26} />}
        </motion.button>
        <label className="validate">
          <input type="checkbox" checked={validated} onChange={(e) => setValidated(e.target.checked)} />
          Validé
        </label>
        {dirty && (
          <button type="button" className="btn btn-primary" onClick={() => save()} disabled={saving}>
            <IconCheck size={22} />
          </button>
        )}
      </div>
    </li>
  )
}
