// Carte d'une demande pour le boutiquier : ce qu'il faut (photo, modèle, pièce, place) et sa réponse
// « Dispo » (prix, qualité, qui livre) ou « Pas en stock ». Utilisée sur la page de traitement /vente/:id.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { sendOffer, useMyOffer, type Delivery, type Quality } from '../../lib/offers'
import { p } from '../../lib/phrases'
import type { Recording } from '../../lib/recorder'
import type { PartRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { IconCheck, IconClose, IconCourier, IconSeller, IconPlay } from '../../components/icons'
import { OfferSheet } from './OfferSheet'
import { RequestVisual } from './RequestVisual'
import { VOICE_ENABLED } from '../../lib/features'
import { newRequestAnnouncement } from './announce'

export function InboxCard({
  request: r,
  fresh,
  partPhoto,
  onAnswer,
  onSent,
}: {
  request: PartRequest
  fresh: boolean
  partPhoto?: string | null
  onAnswer?: (id: string, a: 'none' | 'priced' | 'no') => void
  /** Réponse envoyée (prix ou pas en stock) : la page de traitement revient à l'accueil. */
  onSent?: () => void
}) {
  const { user, profile } = useSession()
  const myOffer = useMyOffer(r.id, user?.uid)
  const answer = myOffer === undefined ? null : !myOffer ? 'none' : myOffer.available ? 'priced' : 'no'
  useEffect(() => {
    if (answer) onAnswer?.(r.id, answer)
  }, [answer, r.id, onAnswer])
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)

  const respond = async (o: { available: boolean; price?: number; quality?: Quality; delivery?: Delivery; voice?: Recording | null }) => {
    if (!user || !profile) return
    setBusy(true)
    try {
      await sendOffer({ requestId: r.id, seller: { uid: user.uid, name: profile.name, place: profile.place }, ...o })
      setSheet(false)
      void announce([p('offre_envoyee')], { alarm: 'success' })
      onSent?.()
    } catch (e) {
      console.error('[seller] offre', e)
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`card inbox-card${fresh ? ' alarm-pulse is-fresh' : ''}`}>
      <RequestVisual request={r} partPhoto={partPhoto} />

      {myOffer ? (
        <div className="my-offer">
          <CardVoice request={r} />
          {myOffer.available ? (
            <span className="offer-price is-ok">
              <IconCheck size={26} />
              <span className="offer-price-num">{myOffer.price?.toLocaleString('fr-FR')}</span>
              <small>F</small>
              {myOffer.delivery === 'seller' ? <IconSeller size={24} /> : myOffer.delivery === 'courier' ? <IconCourier size={24} /> : null}
            </span>
          ) : (
            <span className="offer-pill is-no">
              <IconClose size={20} /> Pas en stock
            </span>
          )}
          <button type="button" className="btn btn-icon" aria-label="Modifier" onClick={() => setSheet(true)} disabled={busy}>
            ✎
          </button>
        </div>
      ) : (
        <div className="respond-row">
          <CardVoice request={r} />
          <motion.button
            type="button"
            className="btn respond-ok"
            whileTap={{ scale: 0.94 }}
            disabled={busy || myOffer === undefined}
            onClick={() => setSheet(true)}
          >
            <IconCheck size={26} /> Dispo
          </motion.button>
          <motion.button
            type="button"
            className="btn respond-no"
            whileTap={{ scale: 0.94 }}
            disabled={busy || myOffer === undefined}
            onClick={() => {
              void playSound('tap')
              void respond({ available: false })
            }}
          >
            <IconClose size={26} /> Pas en stock
          </motion.button>
        </div>
      )}

      <AnimatePresence>
        {sheet && (
          <OfferSheet
            title={r.modelName}
            initialPrice={myOffer?.price}
            initialQuality={myOffer?.quality}
            initialDelivery={myOffer?.delivery}
            onClose={() => setSheet(false)}
            onSend={(o) => respond({ available: true, ...o })}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

/** Écouter : la note vocale du réparateur si elle existe, sinon l'annonce wolof de la demande. */
function CardVoice({ request: r }: { request: PartRequest }) {
  return VOICE_ENABLED && r.voiceNoteUrl ? (
    <button type="button" className="btn btn-icon" aria-label="Écouter la note" onClick={() => void new Audio(r.voiceNoteUrl!).play()}>
      <IconPlay size={26} className="gold-text" />
    </button>
  ) : (
    <AudioHint segments={newRequestAnnouncement(r)} auto={false} />
  )
}
