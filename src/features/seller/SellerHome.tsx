// Tableau de bord boutiquier en temps réel (CLAUDE.md §5.1) : alarme à chaque nouvelle demande,
// réponse Disponible + prix + qualité ou Pas en stock, pièces à préparer.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { useBrands, useParts } from '../../lib/catalog'
import { sendOffer, useMyOffer, useSellerAccepted, useSellerInbox, type Delivery, type Quality } from '../../lib/offers'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import type { Recording } from '../../lib/recorder'
import type { PartRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AlarmGate } from '../../components/AlarmGate'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { Header } from '../../components/Header'
import { IconCheck, IconClose, IconCourier, IconHourglass, IconSeller, IconSpeaker } from '../../components/icons'
import { listItem } from '../../motion/variants'
import { OfferSheet } from './OfferSheet'
import { PrepareCard } from './PrepareCard'
import { RequestVisual } from './RequestVisual'
import './seller.css'
import { RoleCard } from '../../components/RoleBadge'
import { setOnline } from '../../lib/presence'
import { notifyLocal, VIBRATE } from '../../lib/notify'
import { HistoryLink } from '../../components/HistoryLink'

function newRequestAnnouncement(r: PartRequest): Segment[] {
  return [p('nouvelle'), { tech: PART_LABELS[r.partId] ?? r.partId }, { tech: r.modelName }, p('bereb'), { digits: r.repairerPlace }]
}

export function SellerHome() {
  const { user, profile } = useSession()
  const { brands } = useBrands()
  const { requests, ready, isNew } = useSellerInbox(profile?.brands)
  const accepted = useSellerAccepted(user?.uid)
  const parts = useParts()
  const partPhoto = (id: string) => parts.find((pt) => pt.id === id)?.photo
  const mine = brands.filter((b) => profile?.brands?.includes(b.id))
  const offline = profile?.online === false

  // Nouvelles demandes (pas celles déjà là au chargement) : alarme, puis annonce wolof, halo pulsé.
  // Appli en arrière-plan : notification du téléphone en plus (même tag que le push, pas de doublon).
  const alerted = useRef<Set<string>>(new Set())
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!ready) return
    const added = requests.filter((r) => isNew(r.id) && !alerted.current.has(r.id))
    if (!added.length) return
    added.forEach((r) => alerted.current.add(r.id))
    // Hors ligne : pas d'alarme (la liste se met à jour quand même).
    if (!offline) {
      const r = added[0]
      void announce(newRequestAnnouncement(r), { alarm: 'newRequest' })
      notifyLocal({
        title: `🔔 ${PART_LABELS[r.partId] ?? r.partId} · ${r.modelName}`,
        body: `📍 Place ${r.repairerPlace}`,
        tag: `req-${r.id}`,
        url: '/',
        vibrate: VIBRATE.newRequest,
      })
    }
    const ids = new Set(added.map((r) => r.id))
    queueMicrotask(() => setFresh(ids))
    const t = setTimeout(() => setFresh(new Set()), 2400)
    return () => clearTimeout(t)
  }, [requests, ready, offline, isNew])

  // Offre acceptée : « Préparez la pièce ».
  const acceptedSeen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!acceptedSeen.current) {
      acceptedSeen.current = new Set(accepted.map((r) => r.id))
      return
    }
    const added = accepted.filter((r) => !acceptedSeen.current!.has(r.id))
    added.forEach((r) => acceptedSeen.current!.add(r.id))
    const r = added[0]
    if (!r) return
    // « Waajal pees bi » (préparez la pièce) + pièce ; sans coursier actif : « Amul coursier…, yaa koy yóbbu ».
    const part = { tech: PART_LABELS[r.partId] ?? r.partId }
    void announce(r.noCourier ? [p('prepare'), part, p('aucun_coursier')] : [p('prepare'), part], { alarm: 'course' })
    notifyLocal({
      title: `✅ ${part.tech} · ${r.modelName}`,
      body: `📍 Place ${r.repairerPlace}`,
      tag: `course-${r.courseId}`,
      url: '/',
      vibrate: VIBRATE.deliverNow,
    })
  }, [accepted])

  return (
    <>
      <Header />
      <main className="screen">
        <RoleCard />
        <HistoryLink />
        <div className="step-head">
          <div className="brand-row" aria-label="Mes marques">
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
              <PrepareCard key={r.id} request={r} partPhoto={partPhoto(r.partId)} />
            ))}
          </section>
        )}

        {offline && user && profile ? (
          <div className="card empty-state offline-card">
            <span className="online-dot" aria-hidden="true" />
            <strong>Hors ligne</strong>
            <motion.button
              type="button"
              className="btn btn-primary btn-wide"
              whileTap={{ scale: 0.95 }}
              onClick={async () => {
                await setOnline(user.uid, profile, true)
                void playSound('success')
                void announce([p('en_ligne')])
              }}
            >
              <span className="online-dot is-green" aria-hidden="true" /> En ligne
            </motion.button>
          </div>
        ) : !ready ? (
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
                  <InboxCard request={r} fresh={fresh.has(r.id)} partPhoto={partPhoto(r.partId)} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </main>
    </>
  )
}

function InboxCard({ request: r, fresh, partPhoto }: { request: PartRequest; fresh: boolean; partPhoto?: string | null }) {
  const { user, profile } = useSession()
  const myOffer = useMyOffer(r.id, user?.uid)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)

  const respond = async (o: { available: boolean; price?: number; quality?: Quality; delivery?: Delivery; voice?: Recording | null }) => {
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
  return r.voiceNoteUrl ? (
    <button type="button" className="btn btn-icon" aria-label="Écouter la note" onClick={() => void new Audio(r.voiceNoteUrl!).play()}>
      <IconSpeaker size={26} className="gold-text" />
    </button>
  ) : (
    <AudioHint segments={newRequestAnnouncement(r)} auto={false} />
  )
}
