// Écran coursier (CLAUDE.md §5.1, §9 bis, §11) : validation, Disponible, courses ouvertes avec alarme,
// course en cours « Prendre à Place 32 → Livrer à Place 14 », code de livraison, encaissement.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { doc, updateDoc } from 'firebase/firestore'
import { FirebaseError } from 'firebase/app'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { CourseRoute } from '../../components/CourseRoute'
import {
  claimCourse,
  isToday,
  OPEN_COURSE_TTL_S,
  openCourseAge,
  useCourierHistory,
  useFreshOpenCourses,
  useMyActiveCourses,
  type OpenCourse,
} from '../../lib/courses'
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
import { IconBell, IconCheck, IconClose, IconCourier, IconHistory, IconHourglass, IconPlace } from '../../components/icons'
import { listItem, spring } from '../../motion/variants'
import { ActiveCourse } from './ActiveCourse'
import './courier.css'
import { RoleCard } from '../../components/RoleBadge'
import { notifyLocal, VIBRATE } from '../../lib/notify'
import { DayCard } from '../../components/home/DayCard'
import { Section } from '../../components/home/Section'
import { CourseRow } from '../../components/home/Rows'

export function CourierHome() {
  const { user, profile } = useSession()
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

  return <CourierActive uid={user.uid} available={c.available} />
}

/** Accueil coursier, rangé comme Wave : carte du jour (gains + Disponible), En cours, Courses, Récent. */
function CourierActive({ uid, available }: { uid: string; available: boolean }) {
  const [delivered, setDelivered] = useState<number | null>(null)
  const { value: active } = useMyActiveCourses(uid)
  const { value: open, ready, now } = useFreshOpenCourses(true)
  const { value: history } = useCourierHistory(uid)
  const today = history.filter((h) => isToday(h.deliveredAt) && (h.status === 'livree' || h.status === 'cloturee'))
  const earned = today.reduce((s, h) => s + (h.fee ?? 0), 0)
  const recent = history.filter((h) => h.status === 'livree' || h.status === 'cloturee').slice(0, 3)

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
      title: `🛵 Course +${o.fee} F`,
      body: o.dropoffPlace ? `🏪 ${o.pickupPlace} → 🔧 ${o.dropoffPlace}` : `📍 Place ${o.pickupPlace}`,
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
      <Header />
      <main className="screen home">
        <DayCard
          value={earned.toLocaleString('fr-FR')}
          unit="F"
          label="Gains du jour"
          side={
            <>
              <IconCheck size={22} /> {today.length}
            </>
          }
          voice={[p('gains_jour'), { amount: earned }]}
          action={
            <motion.button
              type="button"
              className={`day-switch ${available ? 'is-on' : 'is-off'}`}
              whileTap={{ scale: 0.95 }}
              transition={spring}
              onClick={toggle}
              aria-pressed={available}
            >
              <span className="day-switch-dot" aria-hidden="true" />
              <IconCourier size={26} />
              {available ? 'Disponible' : 'Pas disponible'}
            </motion.button>
          }
        />
        <AlarmGate />
        <AnimatePresence>
          {delivered !== null && <DeliveredBanner key="ok" amount={delivered} onDone={() => setDelivered(null)} />}
        </AnimatePresence>

        {active.length > 0 && (
          <Section icon={<IconCourier size={26} />} title="En cours" count={active.length} tone="move" voice={[p('en_cours')]}>
            <AnimatePresence initial={false}>
              {active.map((course) => (
                <motion.div key={course.id} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <ActiveCourse course={course} onDelivered={setDelivered} />
                </motion.div>
              ))}
            </AnimatePresence>
          </Section>
        )}

        <Section icon={<IconBell size={26} />} title="Courses" count={open.length} voice={[p('courses_dispo')]}>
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
                  <OpenCourseCard course={o} age={openCourseAge(o, now)} />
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
        </Section>

        {recent.length > 0 && (
          <Section icon={<IconHistory size={26} />} title="Récent" voice={[p('recent')]} more="/historique">
            <ul className="tx-list">
              {recent.map((c) => (
                <li key={c.id}>
                  <CourseRow course={c} role="courier" />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>
    </>
  )
}

function OpenCourseCard({ course: o, age }: { course: OpenCourse; age: number }) {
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
      {/* Temps restant : la barre se vide en 2 min, puis la course disparaît. */}
      <span className="oc-timer" aria-hidden="true">
        <span style={{ animationDuration: `${OPEN_COURSE_TTL_S}s`, animationDelay: `-${Math.max(0, age)}s` }} />
      </span>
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
