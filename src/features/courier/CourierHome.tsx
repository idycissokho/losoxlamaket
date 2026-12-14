// Écran coursier (CLAUDE.md §5.1, §9 bis, §11) : validation, Disponible, courses ouvertes avec alarme,
// course en cours « Prendre à Place 32 → Livrer à Place 14 », code de livraison, encaissement.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { doc, updateDoc } from 'firebase/firestore'
import { FirebaseError } from 'firebase/app'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { CourseRoute } from '../../components/CourseRoute'
import { claimCourse, isToday, useCourierHistory, useMyActiveCourses, useOpenCourses, type OpenCourse } from '../../lib/courses'
import { autoApproveCouriers } from '../../lib/appConfig'
import { db } from '../../lib/firebase'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { AlarmGate } from '../../components/AlarmGate'
import { AudioHint } from '../../components/AudioHint'
import { Confetti } from '../../components/Confetti'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { IconCheck, IconClose, IconCourier, IconHourglass, IconPlace } from '../../components/icons'
import { listItem, spring } from '../../motion/variants'
import { ActiveCourse } from './ActiveCourse'
import './courier.css'
import { RoleCard } from '../../components/RoleBadge'
import { notifyLocal, VIBRATE } from '../../lib/notify'
import { HistoryLink } from '../../components/HistoryLink'

export function CourierHome() {
  const { user, profile } = useSession()
  const [delivered, setDelivered] = useState<number | null>(null)
  const c = profile?.courier
  // Validation automatique (config/app) : un coursier inscrit « en attente » passe actif tout seul.
  const pending = c?.status === 'pending'
  const uid = user?.uid
  useEffect(() => {
    if (!uid || !pending) return
    void autoApproveCouriers().then(async (on) => {
      if (on) await updateDoc(doc(db, 'users', uid), { 'courier.status': 'active' }).catch((e) => console.warn('[coursier] activation', e))
    })
  }, [uid, pending])
  if (!user || !c) return null

  if (c.status !== 'active') {
    return (
      <>
        <Header />
        <main className="screen screen-center">
          <RoleCard />
          {c.status === 'pending' ? (
            <motion.div animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
              <IconHourglass size={80} style={{ color: 'var(--wait)' }} />
            </motion.div>
          ) : (
            <IconClose size={80} className="no-text" />
          )}
          <h1 className="title">{c.status === 'pending' ? 'En attente' : 'Compte bloqué'}</h1>
          <AudioHint segments={[p('attente_admin')]} />
        </main>
      </>
    )
  }

  return (
    <>
      <Header />
      <main className="screen">
        <RoleCard />
        <AlarmGate />
        <AnimatePresence>
          {delivered !== null && <DeliveredBanner key="ok" amount={delivered} onDone={() => setDelivered(null)} />}
        </AnimatePresence>
        {/* Courses en cours en haut ; les nouvelles courses restent toujours visibles dessous. */}
        <MyCourses uid={user.uid} onDelivered={setDelivered} />
        <Available uid={user.uid} available={c.available} />
      </main>
    </>
  )
}

function MyCourses({ uid, onDelivered }: { uid: string; onDelivered: (amount: number) => void }) {
  const { value: active } = useMyActiveCourses(uid)
  return (
    <AnimatePresence initial={false}>
      {active.map((course) => (
        <motion.div key={course.id} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <ActiveCourse course={course} onDelivered={onDelivered} />
        </motion.div>
      ))}
    </AnimatePresence>
  )
}

function Available({ uid, available }: { uid: string; available: boolean }) {
  // Les courses ouvertes restent visibles même « Pas disponible » : « Prendre » le remet disponible.
  const { value: open, ready } = useOpenCourses(true)
  const { value: history } = useCourierHistory(uid)
  const today = history.filter((h) => isToday(h.deliveredAt) && (h.status === 'livree' || h.status === 'cloturee'))
  const earned = today.reduce((s, h) => s + (h.fee ?? 0), 0)

  // Nouvelle course : alarme puis « Am na yóbbu bu bees. Demal ci Boutique Fall, bërëb ñett ñaar ».
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!ready) {
      seen.current = null
      return
    }
    if (!seen.current) {
      seen.current = new Set(open.map((o) => o.id))
      return
    }
    const added = open.filter((o) => !seen.current!.has(o.id))
    added.forEach((o) => seen.current!.add(o.id))
    const o = added[0]
    if (!o) return
    void announce([p('course'), p('demci'), { name: o.sellerUid }, p('bereb'), { digits: o.pickupPlace }], { alarm: 'course' })
    notifyLocal({
      title: `🏃 Course +${o.fee} F`,
      body: `📍 Place ${o.pickupPlace}`,
      tag: `course-${o.id}`,
      url: '/',
      vibrate: VIBRATE.course,
    })
  }, [open, ready])

  const toggle = async () => {
    await updateDoc(doc(db, 'users', uid), { 'courier.available': !available })
    void playSound(available ? 'tap' : 'success')
    if (!available) void announce([p('disponible')])
  }

  return (
    <>
      <motion.button
        type="button"
        className={`availability ${available ? 'is-on' : 'is-off'}`}
        whileTap={{ scale: 0.95 }}
        transition={spring}
        onClick={toggle}
        aria-pressed={available}
      >
        <IconCourier size={64} />
        <span>{available ? 'Disponible' : 'Pas disponible'}</span>
      </motion.button>

      <ul className="open-courses">
        {!ready && (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        )}
        <AnimatePresence initial={false}>
          {open.map((o) => (
            <motion.li
              key={o.id}
              layout
              variants={listItem}
              initial={{ opacity: 0, y: -50, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 420, damping: 22 } }}
              exit="exit"
            >
              <OpenCourseCard course={o} />
            </motion.li>
          ))}
        </AnimatePresence>
        {ready && !open.length && (
          <div className="card empty-state">
            <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
              <IconHourglass size={40} style={{ color: 'var(--wait)' }} />
            </motion.span>
          </div>
        )}
      </ul>

      <div className="card today-card">
        <AudioHint segments={[p('jour'), { digits: String(today.length) }, { amount: earned }]} auto={false} />
        <div className="today-stat">
          <IconCheck size={24} className="ok-text" /> <b>{today.length}</b>
        </div>
        <div className="today-stat">
          <b className="today-money">{earned.toLocaleString('fr-FR')}</b> F
        </div>
      </div>
      <HistoryLink />
    </>
  )
}

function OpenCourseCard({ course: o }: { course: OpenCourse }) {
  const [busy, setBusy] = useState(false)
  const voice: Segment[] = [p('course'), p('demci'), { name: o.sellerUid }, p('bereb'), { digits: o.pickupPlace }]
  if (o.dropoffPlace) voice.push(p('yobbu'), p('bereb'), { digits: o.dropoffPlace })
  const take = async () => {
    setBusy(true)
    try {
      await claimCourse({ courseId: o.id })
      void playSound('success')
    } catch (e) {
      const code = e instanceof FirebaseError ? e.code : ''
      const msg = e instanceof Error ? e.message : ''
      const key =
        code === 'functions/already-exists'
          ? p('deja_prise')
          : code === 'functions/failed-precondition' && /Montant/.test(msg)
            ? p('plafond')
            : p('erreur')
      void announce([key], { alarm: 'error' })
      setBusy(false)
    }
  }
  return (
    <div className="card open-course alarm-pulse">
      {o.dropoffPlace ? (
        // Tout se lit en regardant : boutique (nom + place) ──▶ atelier (nom + place).
        <CourseRoute
          from={{ name: o.sellerName, place: o.pickupPlace }}
          to={{ name: o.repairerName, place: o.dropoffPlace }}
          leg="pickup"
          partId={o.partId}
        />
      ) : (
        <span className="place-chip is-big">
          <IconPlace size={22} /> {o.pickupPlace}
        </span>
      )}
      <div className="open-course-info">
        <span className="request-part">
          <PartIcon part={o.partId} size={30} />
        </span>
        <span className="oc-what">
          {o.modelName && <b>{o.modelName}</b>}
          <span className="label">{PART_LABELS[o.partId] ?? o.partId}</span>
        </span>
        <AudioHint segments={voice} auto={false} />
      </div>
      <div className="oc-money">
        <span className="fee" aria-label="Gain">
          <IconCourier size={22} /> +{o.fee.toLocaleString('fr-FR')} F
        </span>
        <span className="oc-collect" aria-label="À encaisser">
          💵 {o.amountToCollect.toLocaleString('fr-FR')} F
        </span>
      </div>
      <motion.button
        type="button"
        className="btn btn-primary take-btn"
        whileTap={{ scale: 0.94 }}
        transition={spring}
        disabled={busy}
        onClick={take}
      >
        {busy ? (
          <span className="dots">
            <span />
            <span />
            <span />
          </span>
        ) : (
          <>
            <IconCourier size={26} /> Prendre
          </>
        )}
      </motion.button>
    </div>
  )
}

function DeliveredBanner({ amount, onDone }: { amount: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <motion.div
      className="card delivered-banner"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={spring}
    >
      <Confetti />
      <span className="check-burst">
        <IconCheck size={44} />
      </span>
      <div className="amount">
        {amount.toLocaleString('fr-FR')} <small>F</small>
      </div>
    </motion.div>
  )
}
