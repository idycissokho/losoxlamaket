// Tableau de bord boutiquier en temps réel (CLAUDE.md §5.1) : alarme à chaque nouvelle demande,
// réponse Disponible + prix + qualité ou Pas en stock, pièces à préparer.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { useBrands } from '../../lib/catalog'
import { sendOffer, useMyOffer, useSellerAccepted, useSellerInbox, type Quality } from '../../lib/offers'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import type { Recording } from '../../lib/recorder'
import type { PartRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AlarmGate } from '../../components/AlarmGate'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { StatusPill } from '../../components/StatusPill'
import { IconCheck, IconClose, IconHourglass, IconPlace, IconSeller, IconSpeaker } from '../../components/icons'
import { listItem } from '../../motion/variants'
import { OfferSheet } from './OfferSheet'
import './seller.css'

function newRequestAnnouncement(r: PartRequest): Segment[] {
  return [p('nouvelle'), { tech: PART_LABELS[r.partId] ?? r.partId }, { tech: r.modelName }, p('bereb'), { digits: r.repairerPlace }]
}

export function SellerHome() {
  const { user, profile } = useSession()
  const { brands } = useBrands()
  const { requests, ready } = useSellerInbox(profile?.brands)
  const accepted = useSellerAccepted(user?.uid)
  const mine = brands.filter((b) => profile?.brands?.includes(b.id))

  // Nouvelles demandes (après le premier chargement) : alarme, puis annonce wolof, halo pulsé.
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!ready) return
    if (!seen.current) {
      seen.current = new Set(requests.map((r) => r.id))
      return
    }
    const added = requests.filter((r) => !seen.current!.has(r.id))
    if (!added.length) return
    added.forEach((r) => seen.current!.add(r.id))
    void announce(newRequestAnnouncement(added[0]), { alarm: 'newRequest' })
    const ids = new Set(added.map((r) => r.id))
    queueMicrotask(() => setFresh(ids))
    const t = setTimeout(() => setFresh(new Set()), 2400)
    return () => clearTimeout(t)
  }, [requests, ready])

  // Offre acceptée : « Préparez la pièce ».
  const acceptedSeen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!acceptedSeen.current) {
      acceptedSeen.current = new Set(accepted.map((r) => r.id))
      return
    }
    const added = accepted.filter((r) => !acceptedSeen.current!.has(r.id))
    added.forEach((r) => acceptedSeen.current!.add(r.id))
    if (added[0])
      void announce([p('accepte'), p('prepare'), { tech: PART_LABELS[added[0].partId] ?? added[0].partId }], { alarm: 'course' })
  }, [accepted])

  return (
    <>
      <Header />
      <main className="screen">
        <div className="step-head">
          <IconSeller size={36} className="gold-text" />
          <h1 className="title">Place {profile?.place}</h1>
          <div className="brand-row">
            {mine.slice(0, 4).map((b) => (
              <BrandBadge key={b.id} brand={b} size={40} />
            ))}
          </div>
        </div>
        <AlarmGate />

        {accepted.length > 0 && (
          <section className="prepare-section" aria-label="À préparer">
            <div className="section-head">
              <IconCheck size={26} className="ok-text" />
              <h2>À préparer</h2>
              <AudioHint segments={[p('prepare')]} auto={false} />
            </div>
            {accepted.map((r) => (
              <div key={r.id} className="card prepare-card">
                <span className="request-part">
                  <PartIcon part={r.partId} size={34} />
                </span>
                <span className="request-info">
                  <b>{r.modelName}</b>
                  <span className="place-chip">
                    <IconPlace size={18} /> {r.repairerPlace}
                  </span>
                </span>
                <StatusPill status={r.status} />
              </div>
            ))}
          </section>
        )}

        {!ready ? (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        ) : requests.length === 0 ? (
          <div className="card empty-state">
            <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
              <IconHourglass size={44} style={{ color: 'var(--wait)' }} />
            </motion.span>
            <AudioHint segments={[p('nouvelle')]} auto={false} />
          </div>
        ) : (
          <ul className="inbox">
            <AnimatePresence initial={false}>
              {requests.map((r) => (
                <motion.li
                  key={r.id}
                  layout
                  variants={listItem}
                  initial={fresh.has(r.id) ? { opacity: 0, y: -60, scale: 0.9 } : 'initial'}
                  animate={
                    fresh.has(r.id)
                      ? { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 420, damping: 22 } }
                      : 'animate'
                  }
                  exit="exit"
                >
                  <InboxCard request={r} fresh={fresh.has(r.id)} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </main>
    </>
  )
}

function InboxCard({ request: r, fresh }: { request: PartRequest; fresh: boolean }) {
  const { user, profile } = useSession()
  const myOffer = useMyOffer(r.id, user?.uid)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)

  const respond = async (o: { available: boolean; price?: number; quality?: Quality; voice?: Recording | null }) => {
    if (!user || !profile) return
    setBusy(true)
    try {
      await sendOffer({ requestId: r.id, seller: { uid: user.uid, name: profile.name, place: profile.place }, ...o })
      setSheet(false)
      void announce([p('offre_envoyee')], { alarm: 'success' })
    } catch (e) {
      console.error('[seller] offre', e)
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`card inbox-card${fresh ? ' alarm-pulse is-fresh' : ''}`}>
      <div className="inbox-top">
        <span className="request-part is-large">
          <PartIcon part={r.partId} size={44} />
        </span>
        <div className="request-info">
          <b className="inbox-model">{r.modelName}</b>
          <span className="label">{PART_LABELS[r.partId] ?? r.partId}</span>
        </div>
        <span className="place-chip is-big">
          <IconPlace size={22} /> {r.repairerPlace}
        </span>
      </div>

      {(r.photoUrl || r.voiceNoteUrl) && (
        <div className="attachments">
          {r.photoUrl && <img src={r.photoUrl} alt="" className="attachment-photo is-small" loading="lazy" />}
          {r.voiceNoteUrl && (
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Écouter la note"
              onClick={() => void new Audio(r.voiceNoteUrl!).play()}
            >
              <IconSpeaker size={26} className="gold-text" />
            </button>
          )}
          <AudioHint segments={newRequestAnnouncement(r)} auto={false} />
        </div>
      )}

      {myOffer ? (
        <div className="my-offer">
          <span className={`offer-pill ${myOffer.available ? 'is-ok' : 'is-no'}`}>
            {myOffer.available ? <IconCheck size={20} /> : <IconClose size={20} />}
            {myOffer.available ? `${myOffer.price?.toLocaleString('fr-FR')} F` : 'Pas en stock'}
          </span>
          <button type="button" className="btn" onClick={() => setSheet(true)} disabled={busy}>
            ✎
          </button>
        </div>
      ) : (
        <div className="respond-row">
          <motion.button
            type="button"
            className="btn respond-ok"
            whileTap={{ scale: 0.94 }}
            disabled={busy || myOffer === undefined}
            onClick={() => setSheet(true)}
          >
            <IconCheck size={30} /> Dispo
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
            <IconClose size={30} /> Pas en stock
          </motion.button>
        </div>
      )}

      <AnimatePresence>
        {sheet && (
          <OfferSheet
            title={r.modelName}
            initialPrice={myOffer?.price}
            initialQuality={myOffer?.quality}
            onClose={() => setSheet(false)}
            onSend={(o) => respond({ available: true, ...o })}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
