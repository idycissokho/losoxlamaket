// Détail d'une demande : statut en direct, pièce jointe, annulation. Offres : phase 4.
import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { useParams } from 'react-router'
import { announce, type Segment } from '../../lib/audio'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { CANCELLABLE, cancelRequest, useRequest, type RequestStatus } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { StatusPill } from '../../components/StatusPill'
import { IconClose, IconHourglass, IconSpeaker } from '../../components/icons'
import './request.css'

const STATUS_VOICE: Partial<Record<RequestStatus, Segment[]>> = {
  offres_recues: [p('offres')],
  annulee: [p('annulee')],
  expiree: [p('expiree')],
}

export function RequestDetail() {
  const { id } = useParams()
  const { request, loading } = useRequest(id)
  const lastStatus = useRef<RequestStatus | null>(null)

  // Changement de statut en direct : son + annonce wolof.
  useEffect(() => {
    if (!request) return
    const prev = lastStatus.current
    lastStatus.current = request.status
    if (prev && prev !== request.status) {
      const voice = STATUS_VOICE[request.status]
      if (voice) void announce(voice, { alarm: request.status === 'offres_recues' ? 'offer' : 'error' })
    }
  }, [request])

  if (loading) {
    return (
      <>
        <Header back="/demandes" />
        <main className="screen screen-center">
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        </main>
      </>
    )
  }
  if (!request) {
    return (
      <>
        <Header back="/demandes" />
        <main className="screen screen-center">
          <IconClose size={56} className="no-text" />
        </main>
      </>
    )
  }

  const waiting = request.status === 'envoyee'
  return (
    <>
      <Header back="/demandes" />
      <main className="screen">
        <div className="card detail-card">
          <span className="request-part is-large">
            <PartIcon part={request.partId} size={48} />
          </span>
          <div className="request-info">
            <b className="detail-model">{request.modelName}</b>
            <span className="label">{PART_LABELS[request.partId] ?? request.partId}</span>
          </div>
          <StatusPill status={request.status} large />
        </div>

        {waiting && (
          <div className="card waiting-card">
            <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
              <IconHourglass size={44} style={{ color: 'var(--wait)' }} />
            </motion.span>
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
            <AudioHint segments={[p('envoyee')]} auto={false} />
          </div>
        )}

        {(request.photoUrl || request.voiceNoteUrl) && (
          <div className="attachments">
            {request.photoUrl && <img src={request.photoUrl} alt="" className="attachment-photo" />}
            {request.voiceNoteUrl && (
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Écouter la note"
                onClick={() => void new Audio(request.voiceNoteUrl!).play()}
              >
                <IconSpeaker size={28} className="gold-text" />
              </button>
            )}
          </div>
        )}

        {CANCELLABLE.includes(request.status) && (
          <motion.button
            type="button"
            className="btn btn-wide cancel-btn"
            whileTap={{ scale: 0.95 }}
            onClick={async () => {
              try {
                await cancelRequest(request.id)
                void playSound('tap')
              } catch (e) {
                console.error('[request] annulation', e)
                void announce([p('erreur')], { alarm: 'error' })
              }
            }}
          >
            <IconClose size={26} /> Annuler
          </motion.button>
        )}
      </main>
    </>
  )
}
