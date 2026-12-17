// Détail d'une demande : statut en direct, offres reçues, choix d'une offre, code de livraison.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { acceptOffer, offerTotal, useDeliveryCode, useOffers, type Offer } from '../../lib/offers'
import { useCourseFee } from '../../lib/appConfig'
import { partLabel } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { CANCELLABLE, cancelRequest, useRequest, type PartRequest, type RequestStatus, useExpireWatch } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { DeliveryCode } from '../../components/DeliveryCode'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { StatusPill } from '../../components/StatusPill'
import {
  IconCash,
  IconCheck,
  IconClose,
  IconCourier,
  IconHourglass,
  IconMobilePay,
  IconPlace,
  IconRepairer,
  IconSeller,
  IconPlay,
} from '../../components/icons'
import { BottomSheet } from '../../components/BottomSheet'
import { VOICE_ENABLED } from '../../lib/features'
import { cascade, listItem, spring } from '../../motion/variants'
import { CourierTrack } from './CourierTrack'
import { DeliveryStatus } from './DeliveryStatus'
import './request.css'
import { OnlineCount } from '../../components/OnlineCount'
import { notifyLocal, VIBRATE } from '../../lib/notify'
import { useCourse } from '../../lib/courses'
import { CourseTimeline } from '../../components/CourseTimeline'
import { IconHistory } from '../../components/icons'

const STATUS_VOICE: Partial<Record<RequestStatus, Segment[]>> = {
  annulee: [p('annulee')],
  expiree: [p('expiree')],
}

// Montant annoncé = ce que le réparateur paiera (pièce, + frais si un coursier l'apporte).
const offerVoice = (o: Offer, fee: number): Segment[] =>
  o.available
    ? [
        { name: o.sellerUid },
        p('dispo'),
        { amount: offerTotal(o, fee) },
        ...(o.delivery === 'courier' ? [p('avec_coursier')] : o.delivery === 'seller' ? [p('livre_lui_meme')] : []),
      ]
    : [{ name: o.sellerUid }, p('indispo')]

export function RequestDetail() {
  const { id } = useParams()
  const { user } = useSession()
  const { request, loading } = useRequest(id)
  useExpireWatch(request ? [request] : [])
  const isOwner = !!request && request.repairerUid === user?.uid
  const offers = useOffers(isOwner ? id : undefined)
  const fee = useCourseFee()
  const code = useDeliveryCode(id, isOwner && !!request?.courseId)
  const lastStatus = useRef<RequestStatus | null>(null)
  const nav = useNavigate()
  // Demande finie pendant qu'il regarde : retour à l'accueil (après la note du coursier, ou tout de suite
  // si le boutiquier a livré lui-même). Ouverte depuis l'historique, elle reste affichée.
  const homeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const goHome = (ms: number) => {
    if (homeTimer.current) return
    homeTimer.current = setTimeout(() => nav('/', { replace: true }), ms)
  }
  useEffect(() => () => void (homeTimer.current && clearTimeout(homeTimer.current)), [])
  const finishSeen = useRef<RequestStatus | null>(null)
  useEffect(() => {
    if (!request || !isOwner) return
    const prev = finishSeen.current
    finishSeen.current = request.status
    const done = (st: RequestStatus | null) => st === 'livree' || st === 'cloturee'
    if (prev && !done(prev) && done(request.status) && !request.courierUid) {
      if (!homeTimer.current) homeTimer.current = setTimeout(() => nav('/', { replace: true }), 4000)
    }
  }, [request, isOwner, nav])
  const seenOffers = useRef<Set<string> | null>(null)

  // Changement de statut en direct : son + annonce wolof.
  useEffect(() => {
    if (!request) return
    const prev = lastStatus.current
    lastStatus.current = request.status
    const voice = STATUS_VOICE[request.status]
    if (prev === 'course_prise' && request.status === 'course_ouverte') void announce([p('coursier_parti')], { alarm: 'course' })
    else if (prev && prev !== request.status && voice) void announce(voice, { alarm: 'error' })
  }, [request])

  // Nouvelle offre : « Boutique Fall, am na ko, 15 000 » / « …, amul ko ».
  useEffect(() => {
    if (!seenOffers.current) {
      if (offers.length || request) seenOffers.current = new Set(offers.map((o) => o.id))
      return
    }
    const added = offers.filter((o) => !seenOffers.current!.has(o.id))
    added.forEach((o) => seenOffers.current!.add(o.id))
    const o = added[0]
    if (!o) return
    void announce(offerVoice(o, fee), { alarm: o.available ? 'offer' : 'error' })
    notifyLocal({
      title: o.available ? `✅ ${o.sellerName} : ${offerTotal(o, fee).toLocaleString('fr-FR')} F` : `❌ ${o.sellerName}`,
      body: `📍 Place ${o.sellerPlace}`,
      tag: `offer-${id}`,
      url: `/demandes/${id}`,
      vibrate: VIBRATE.offer,
    })
  }, [offers, request, fee, id])

  if (loading || !request) {
    return (
      <>
        <Header back="/historique" />
        <main className="screen screen-center">
          {loading ? (
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
          ) : (
            <IconClose size={56} className="no-text" />
          )}
        </main>
      </>
    )
  }

  return (
    <>
      <Header back="/historique" />
      <main className="screen">
        <div className="card detail-card">
          <span className="request-part is-large">
            <PartIcon part={request.partId} size={48} />
          </span>
          <div className="request-info">
            <b className="detail-model">{request.modelName}</b>
            <span className="label">{partLabel(request.partId, request.partName)}</span>
          </div>
          <StatusPill status={request.status} large />
        </div>

        {request.courierUid && <CourierTrack request={request} onRated={() => goHome(1500)} />}
        {request.courseId && !request.courierUid && <DeliveryStatus request={request} />}

        {code && !['livree', 'cloturee'].includes(request.status) && <CodeCard code={code} request={request} />}

        {!request.courseId && <OffersSection request={request} offers={offers} />}

        {request.courseId && <RequestTrace courseId={request.courseId} />}

        {(request.photoUrl || (VOICE_ENABLED && request.voiceNoteUrl)) && (
          <div className="attachments">
            {request.photoUrl && <img src={request.photoUrl} alt="" className="attachment-photo" />}
            {VOICE_ENABLED && request.voiceNoteUrl && (
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Écouter la note"
                onClick={() => void new Audio(request.voiceNoteUrl!).play()}
              >
                <IconPlay size={28} className="gold-text" />
              </button>
            )}
          </div>
        )}

        {isOwner && CANCELLABLE.includes(request.status) && (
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

function OffersSection({ request, offers }: { request: PartRequest; offers: Offer[] }) {
  // Demande aux réparateurs : l'offre vient d'un collègue (icône réparateur), pas d'une boutique.
  const peer = request.audience === 'repairers'
  const Vendor = peer ? IconRepairer : IconSeller
  const [accepting, setAccepting] = useState<string | null>(null)
  const [payFor, setPayFor] = useState<Offer | null>(null)
  const fee = useCourseFee()
  const open = request.status === 'offres_recues' || request.status === 'envoyee'
  const available = offers.filter((o) => o.available).sort((a, b) => offerTotal(a, fee) - offerTotal(b, fee))
  const unavailable = offers.filter((o) => !o.available)

  // Bouton « Accepter » de la notification (/demandes/…?accepter=<offre>) : paiement à la livraison,
  // comme « À la livraison » ici. Seulement si l'offre est encore là et la demande encore ouverte.
  const [params, setParams] = useSearchParams()
  const wanted = params.get('accepter')
  const autoDone = useRef(false)
  useEffect(() => {
    if (!wanted || autoDone.current || !offers.length) return
    autoDone.current = true
    setParams({}, { replace: true })
    const o = offers.find((x) => x.id === wanted && x.available)
    if (!o || !open) return
    setAccepting(o.id)
    acceptOffer(request.id, o.id)
      .then(() => void playSound('success'))
      .catch((e) => {
        console.info('[request] acceptation (notification)', e)
        void announce([p('erreur')], { alarm: 'error' })
        setAccepting(null)
      })
  }, [wanted, offers, open, request.id, setParams])

  if (request.status === 'envoyee' && !available.length) {
    return (
      <div className="card waiting-card">
        <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
          <IconHourglass size={44} style={{ color: 'var(--wait)' }} />
        </motion.span>
        <div className="dots">
          <span />
          <span />
          <span />
        </div>
        {unavailable.length > 0 && <span className="no-count">✕ {unavailable.length}</span>}
        <AudioHint segments={[p('envoyee')]} auto={false} />
        <OnlineCount role={peer ? 'repairer' : 'seller'} brandId={request.brandId} />
      </div>
    )
  }
  if (!available.length && !unavailable.length) return null

  const accept = async (o: Offer) => {
    setAccepting(o.id)
    try {
      await acceptOffer(request.id, o.id)
      void playSound('success')
    } catch (e) {
      console.error('[request] acceptation', e)
      void announce([p('erreur')], { alarm: 'error' })
      setAccepting(null)
    }
  }

  return (
    <section className="offers" aria-label="Offres">
      <div className="section-head">
        <Vendor size={26} className="gold-text" />
        <h2>Offres</h2>
        <AudioHint segments={[p('choisir_offre')]} auto={false} />
      </div>
      <motion.ul className="offer-list" variants={cascade} initial="initial" animate="animate">
        <AnimatePresence initial={false}>
          {available.map((o, i) => (
            <motion.li key={o.id} layout variants={listItem} exit="exit">
              {/* Comme le récapitulatif d'un paiement Wave : à qui (boutique, place), le détail ligne par ligne
                  (pièce, livraison), le total en gros, puis deux boutons de paiement (mobile / à la livraison). */}
              <div className={`card offer-card receipt${i === 0 ? ' is-best' : ''}`}>
                <div className="rc-head">
                  <span className="rc-avatar" aria-hidden="true">
                    <Vendor size={28} />
                  </span>
                  <span className="rc-who">
                    <b className="rc-name">{o.sellerName}</b>
                    <span className="rc-place">
                      <IconPlace size={18} /> Place <b>{o.sellerPlace}</b>
                    </span>
                  </span>
                  {i === 0 && available.length > 1 && (
                    <span className="rc-best">
                      <IconCheck size={16} /> Moins cher
                    </span>
                  )}
                </div>
                <dl className="rc-lines">
                  <div className="rc-line">
                    <dt>
                      <span className="rc-ico">
                        <PartIcon part={request.partId} size={22} />
                      </span>
                      {partLabel(request.partId, request.partName)}
                      <span className={`rc-quality ${o.quality === 'original' ? 'is-original' : ''}`}>
                        {o.quality === 'original' ? '★ Original' : '☆ Copie'}
                      </span>
                    </dt>
                    <dd>{(o.price ?? 0).toLocaleString('fr-FR')} F</dd>
                  </div>
                  {o.delivery === 'seller' ? (
                    <div className="rc-line">
                      <dt>
                        <span className="rc-ico is-ok">
                          <Vendor size={22} />
                        </span>
                        Il apporte
                      </dt>
                      <dd className="is-free">0 F</dd>
                    </div>
                  ) : o.delivery === 'courier' ? (
                    <div className="rc-line">
                      <dt>
                        <span className="rc-ico is-move">
                          <IconCourier size={22} />
                        </span>
                        Coursier
                      </dt>
                      <dd>{fee.toLocaleString('fr-FR')} F</dd>
                    </div>
                  ) : null}
                  <div className="rc-line rc-total">
                    <dt>Total</dt>
                    <dd>
                      {offerTotal(o, fee).toLocaleString('fr-FR')} <small>F</small>
                    </dd>
                  </div>
                </dl>
                <AudioHint segments={offerVoice(o, fee)} auto={false} />
                {VOICE_ENABLED && o.voiceNoteUrl && (
                  <div className="offer-buttons">
                    <button
                      type="button"
                      className="btn btn-icon"
                      aria-label="Note du boutiquier"
                      onClick={() => void new Audio(o.voiceNoteUrl!).play()}
                    >
                      🎙
                    </button>
                  </div>
                )}
                {/* Deux façons de payer à la place de « OK » (décision du porteur, déc. 2026) : à gauche le
                    paiement mobile (Wave / Orange Money, dessiné mais pas encore branché), à droite le paiement
                    à la livraison, qui accepte l'offre. */}
                <div className="pay-buttons">
                  <motion.button
                    type="button"
                    className="btn pay-btn pay-mobile"
                    whileTap={{ scale: 0.94 }}
                    transition={spring}
                    disabled={!!accepting || !open}
                    onClick={() => {
                      setPayFor(o)
                      void announce([p('paye_mobile_bientot')])
                    }}
                  >
                    <IconMobilePay size={26} />
                    <span className="pay-txt">
                      <b>Wave</b>
                      <small>Orange Money</small>
                    </span>
                  </motion.button>
                  <motion.button
                    type="button"
                    className="btn btn-primary pay-btn pay-cash"
                    whileTap={{ scale: 0.94 }}
                    transition={spring}
                    disabled={!!accepting || !open}
                    onClick={() => accept(o)}
                  >
                    {accepting === o.id ? (
                      <span className="dots">
                        <span />
                        <span />
                        <span />
                      </span>
                    ) : (
                      <>
                        <IconCash size={26} />
                        <span className="pay-txt">
                          <b>À la livraison</b>
                          <small>{offerTotal(o, fee).toLocaleString('fr-FR')} F</small>
                        </span>
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            </motion.li>
          ))}
          {unavailable.map((o) => (
            <motion.li key={o.id} layout variants={listItem} exit="exit">
              <div className="card offer-card receipt is-unavailable">
                <div className="rc-head">
                  <span className="rc-avatar" aria-hidden="true">
                    <Vendor size={28} />
                  </span>
                  <span className="rc-who">
                    <b className="rc-name">{o.sellerName}</b>
                    <span className="rc-place">
                      <IconPlace size={18} /> Place <b>{o.sellerPlace}</b>
                    </span>
                  </span>
                  <span className="offer-pill is-no">
                    <IconClose size={18} /> Pas en stock
                  </span>
                </div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
      <MobilePaySheet
        offer={payFor}
        total={payFor ? offerTotal(payFor, fee) : 0}
        onClose={() => setPayFor(null)}
        onCash={() => {
          const o = payFor
          setPayFor(null)
          if (o) void accept(o)
        }}
      />
    </section>
  )
}

/** Paiement mobile : Wave et Orange Money dessinés mais pas encore branchés (v2, §11). Noms dans des ronds
 *  de couleur, pas les logos officiels (§7.3). On propose de payer à la livraison à la place. */
function MobilePaySheet({
  offer,
  total,
  onClose,
  onCash,
}: {
  offer: Offer | null
  total: number
  onClose: () => void
  onCash: () => void
}) {
  return (
    <BottomSheet open={!!offer} onClose={onClose} label="Payer par mobile">
      <div className="paysheet">
        <h2 className="paysheet-title">
          <IconMobilePay size={24} className="gold-text" /> Payer par mobile
        </h2>
        <div className="paysheet-total">
          {total.toLocaleString('fr-FR')} <small>F</small>
        </div>
        <ul className="paysheet-list">
          <li className="paysheet-opt">
            <span className="pm-badge pm-wave" aria-hidden="true">
              W
            </span>
            <b>Wave</b>
            <span className="pm-soon">
              <IconHourglass size={16} /> Bientôt
            </span>
          </li>
          <li className="paysheet-opt">
            <span className="pm-badge pm-om" aria-hidden="true">
              OM
            </span>
            <b>Orange Money</b>
            <span className="pm-soon">
              <IconHourglass size={16} /> Bientôt
            </span>
          </li>
        </ul>
        <motion.button
          type="button"
          className="btn btn-primary btn-wide pay-btn pay-cash"
          whileTap={{ scale: 0.95 }}
          transition={spring}
          onClick={onCash}
        >
          <IconCash size={26} />
          <span className="pay-txt">
            <b>À la livraison</b>
            <small>{total.toLocaleString('fr-FR')} F</small>
          </span>
        </motion.button>
      </div>
    </BottomSheet>
  )
}

/** Code à donner au coursier + montant à payer à la livraison (§11). */
function CodeCard({ code, request }: { code: string; request: PartRequest }) {
  const announced = useRef(false)
  useEffect(() => {
    if (announced.current) return
    announced.current = true
    void announce([p('accepte'), { digits: code }], { alarm: 'course' })
  }, [code])
  return (
    <motion.div className="card code-card" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
      <DeliveryCode code={code} />
      {request.amountToCollect != null && (
        <div className="amount">
          {request.amountToCollect.toLocaleString('fr-FR')} <small>F</small>
        </div>
      )}
      <AudioHint segments={[p('accepte'), { digits: code }]} auto={false} />
    </motion.div>
  )
}

/** Suivi de la vente pour le réparateur : chaque étape avec l'heure, et le détail complet d'un toucher. */
function RequestTrace({ courseId }: { courseId: string }) {
  const { value: course } = useCourse(courseId)
  if (!course) return null
  return (
    <section className="card">
      <div className="section-head">
        <h2>Suivi</h2>
        <AudioHint segments={[p('suivi')]} auto={false} />
      </div>
      <CourseTimeline course={course} />
      <Link to={`/courses/${courseId}`} className="btn btn-wide">
        <IconHistory size={24} /> Détail
      </Link>
    </section>
  )
}
