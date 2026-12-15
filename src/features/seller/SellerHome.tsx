// Tableau de bord boutiquier en temps réel (CLAUDE.md §5.1) : alarme à chaque nouvelle demande,
// réponse Disponible + prix + qualité ou Pas en stock, pièces à préparer.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { useBrands } from '../../lib/catalog'
import { useSellerAccepted, useSellerInbox } from '../../lib/offers'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { AlarmGate } from '../../components/AlarmGate'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { Header } from '../../components/Header'
import { IconBell, IconCheck, IconHistory, IconHourglass, IconSearch } from '../../components/icons'
import { listItem } from '../../motion/variants'
import { SellerRequestRow, type Answer } from './SellerRows'
import { useNavigate } from 'react-router'
import { RequestRow } from '../../components/home/Rows'
import './seller.css'
import { newRequestAnnouncement } from './announce'
import { setOnline } from '../../lib/presence'
import { notifyLocal, VIBRATE } from '../../lib/notify'
import { DayCard } from '../../components/home/DayCard'
import { Section } from '../../components/home/Section'
import { Services, scrollToId } from '../../components/home/Services'
import { CourseRow } from '../../components/home/Rows'
import { isToday, useMyCourses } from '../../lib/courses'

export function SellerHome() {
  const { user, profile } = useSession()
  const { brands } = useBrands()
  const { requests, ready, isNew } = useSellerInbox(profile?.brands)
  const { list: accepted, ready: acceptedReady } = useSellerAccepted(user?.uid)
  const nav = useNavigate()
  const mine = brands.filter((b) => profile?.brands?.includes(b.id))
  const offline = profile?.online === false
  const { value: sales } = useMyCourses('sellerUid', user?.uid)
  const soldToday = sales.filter((c) => isToday(c.createdAt))
  const recent = sales.filter((c) => c.status === 'livree' || c.status === 'cloturee').slice(0, 3)
  // Ma réponse à chaque demande (remontée par les cartes) : sans réponse d'abord, « Pas en stock » retiré.
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const onAnswer = useCallback((id: string, a: Answer) => setAnswers((s) => (s[id] === a ? s : { ...s, [id]: a })), [])
  const rank = (id: string) => (answers[id] === 'priced' ? 1 : 0)
  const inbox = requests.filter((r) => answers[r.id] !== 'no').sort((a, b) => rank(a.id) - rank(b.id))
  const toAnswer = inbox.filter((r) => rank(r.id) === 0).length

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
    if (!acceptedReady) return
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
    // Le traitement se fait sur sa page, pas sur l'accueil.
    nav(`/vente/${r.id}`)
  }, [accepted, acceptedReady, nav])

  return (
    <>
      <Header />
      <main className="screen home">
        <DayCard
          value={soldToday.reduce((t, c) => t + c.piecePrice, 0).toLocaleString('fr-FR')}
          unit="F"
          label="Ventes du jour"
          side={
            <>
              <IconCheck size={22} /> {soldToday.length}
            </>
          }
          voice={[p('ventes_jour'), { amount: soldToday.reduce((t, c) => t + c.piecePrice, 0) }]}
          action={
            <div className="brand-row day-brands" aria-label="Mes marques">
              {mine.slice(0, 5).map((b) => (
                <BrandBadge key={b.id} brand={b} size={36} />
              ))}
            </div>
          }
        />
        <AlarmGate />

        <Services
          items={[
            { label: 'Demandes', onClick: () => scrollToId('demandes'), icon: <IconBell size={26} />, badge: toAnswer, tone: 'wait' },
            { label: 'En cours', onClick: () => scrollToId('en-cours'), icon: <IconCheck size={26} />, badge: accepted.length, tone: 'ok' },
            { label: 'Rechercher', to: '/rechercher', icon: <IconSearch size={26} />, tone: 'move' },
            { label: 'Historique', to: '/historique', icon: <IconHistory size={26} /> },
          ]}
        />

        <Section id="demandes" icon={<IconBell size={26} />} title="Demandes" count={toAnswer} voice={[p('demandes_recues')]}>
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
          ) : inbox.length === 0 ? (
            <div className="card empty-state">
              <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
                <IconHourglass size={44} style={{ color: 'var(--wait)' }} />
              </motion.span>
              <AudioHint segments={[p('nouvelle')]} auto={false} />
            </div>
          ) : (
            <ul className="tx-list">
              <AnimatePresence initial={false}>
                {inbox.map((r) => (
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
                    <SellerRequestRow request={r} fresh={fresh.has(r.id)} onAnswer={onAnswer} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </Section>

        {accepted.length > 0 && (
          <Section id="en-cours" icon={<IconCheck size={26} />} title="En cours" count={accepted.length} tone="ok" voice={[p('prepare')]}>
            <ul className="tx-list">
              {accepted.map((r) => (
                <li key={r.id}>
                  <RequestRow request={r} to={`/vente/${r.id}`} noAmount />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {recent.length > 0 && (
          <Section icon={<IconHistory size={26} />} title="Récent" voice={[p('recent')]} more="/historique">
            <ul className="tx-list">
              {recent.map((c) => (
                <li key={c.id}>
                  <CourseRow course={c} role="seller" />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>
    </>
  )
}
