// Pièce vendue : le boutiquier choisit « Je livre » ou « Coursier » (60 s, sinon coursiers alertés),
// coursier qui vient (photo + nom), remise, puis argent reçu ; ou il livre lui-même avec le code (§5.1, §11).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { announce } from '../../lib/audio'
import {
  callCourier,
  confirmPayment,
  confirmPickup,
  courseDeadline,
  COURIER_WAIT_MS,
  sellerDelivers,
  useCourse,
  useCourseTick,
  useUser,
} from '../../lib/courses'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { Avatar } from '../../components/Avatar'
import { StatusPill } from '../../components/StatusPill'
import { CodeEntry } from '../../components/CodeEntry'
import { IconCheck, IconClose, IconCourier, IconHourglass, IconSeller } from '../../components/icons'
import { spring } from '../../motion/variants'
import { RequestVisual } from './RequestVisual'
import { OnlineCount } from '../../components/OnlineCount'
import { CourseRoute } from '../../components/CourseRoute'
import { notifyLocal, VIBRATE } from '../../lib/notify'

export function PrepareCard({ request: r, partPhoto }: { request: PartRequest; partPhoto?: string | null }) {
  const { value: course } = useCourse(r.courseId)
  const { value: courier } = useUser(course?.courierUid)
  const { value: repairer } = useUser(course?.mode === 'seller' ? course.repairerUid : null)
  const [busy, setBusy] = useState(false)
  useCourseTick(course)

  // Relance faute de coursier : alarme + « Amagul coursier » (une fois par relance).
  const reminded = useRef(course?.reminders ?? 0)
  useEffect(() => {
    const n = course?.reminders ?? 0
    if (n > reminded.current && course?.status === 'ouverte') void announce([p('pas_coursier')], { alarm: 'course' })
    reminded.current = n
  }, [course?.reminders, course?.status])

  // 2 min sans coursier : la course sort de la file ; alarme + « aucun coursier disponible ».
  const prevStatus = useRef(course?.status)
  useEffect(() => {
    const st = course?.status
    if (st === 'ouverte' && prevStatus.current === 'prise') void announce([p('coursier_parti')], { alarm: 'course' })
    if (st === 'sans_coursier' && prevStatus.current && prevStatus.current !== st) {
      void announce([p('coursier_indispo')], { alarm: 'error' })
      notifyLocal({
        title: '🛵 ✕',
        body: `📍 Place ${course?.dropoffPlace}`,
        tag: `course-${course?.id}`,
        url: '/',
        vibrate: VIBRATE.courierUnavailable,
      })
    }
    prevStatus.current = st
  }, [course?.status, course?.dropoffPlace, course?.id])

  // Le choix arrive : le faire défiler au milieu de l'écran (les boutons ne restent pas sous le sous-titre).
  const choiceRef = useRef<HTMLDivElement>(null)
  const choosing = course?.status === 'a_choisir' || course?.status === 'sans_coursier'
  useEffect(() => {
    if (!choosing) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    choiceRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  }, [choosing])

  const act = async (fn: () => Promise<unknown>, voice: Parameters<typeof announce>[0]) => {
    setBusy(true)
    try {
      await fn()
      void announce(voice, { alarm: 'success' })
    } catch (e) {
      console.error('[seller] course', e)
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card prepare-card">
      <div className="prepare-status">
        <StatusPill status={r.status} />
      </div>
      <RequestVisual request={r} partPhoto={partPhoto} />

      {course?.status === 'a_choisir' && (
        <div className={`delivery-choice${course.noCourier ? ' is-no-courier' : ''}`} ref={choiceRef}>
          <div className="choice-head">
            {course.noCourier ? (
              // Aucun coursier actif : le boutiquier le voit tout de suite (0 en rouge) et livre lui-même.
              <OnlineCount role="courier" />
            ) : (
              <span className="choice-q">
                <IconSeller size={26} /> / <IconCourier size={26} />
              </span>
            )}
            <AudioHint segments={[course.noCourier ? p('aucun_coursier') : p('livraison_choix')]} auto={false} />
          </div>
          <Countdown deadline={courseDeadline(course)} />
          <div className="choice-buttons">
            <motion.button
              type="button"
              className={`btn choice-btn${course.noCourier ? ' btn-primary' : ''}`}
              whileTap={{ scale: 0.94 }}
              transition={spring}
              disabled={busy}
              onClick={() => {
                void playSound('tap')
                void act(() => sellerDelivers({ courseId: course.id }), [p('saisir_code')])
              }}
            >
              <IconSeller size={34} /> Je livre
            </motion.button>
            <motion.button
              type="button"
              className={`btn choice-btn${course.noCourier ? '' : ' btn-primary'}`}
              whileTap={{ scale: 0.94 }}
              transition={spring}
              disabled={busy}
              onClick={() => {
                void playSound('tap')
                void act(() => callCourier({ courseId: course.id }), [p('course')])
              }}
            >
              <IconCourier size={34} /> Coursier
            </motion.button>
          </div>
        </div>
      )}

      {course?.status === 'sans_coursier' && (
        <div className="delivery-choice is-no-courier" ref={choiceRef} role="alert">
          <div className="choice-head">
            <span className="choice-q no-courier-mark">
              <IconCourier size={30} /> <IconClose size={26} />
            </span>
            <AudioHint segments={[p('coursier_indispo')]} auto={false} />
          </div>
          <div className="choice-buttons">
            <motion.button
              type="button"
              className="btn choice-btn btn-primary"
              whileTap={{ scale: 0.94 }}
              transition={spring}
              disabled={busy}
              onClick={() => {
                void playSound('tap')
                void act(() => sellerDelivers({ courseId: course.id }), [p('saisir_code')])
              }}
            >
              <IconSeller size={34} /> Je livre
            </motion.button>
            <motion.button
              type="button"
              className="btn choice-btn"
              whileTap={{ scale: 0.94 }}
              transition={spring}
              disabled={busy}
              onClick={() => {
                void playSound('tap')
                void act(() => callCourier({ courseId: course.id }), [p('course')])
              }}
            >
              <IconCourier size={34} /> Coursier
            </motion.button>
          </div>
          <OnlineCount role="courier" />
        </div>
      )}

      {course?.status === 'ouverte' && (
        <div className={`courier-search${course.reminders ? ' is-late' : ''}`}>
          <div className="choice-head">
            <span className="search-icon">{course.reminders ? <IconHourglass size={30} /> : <IconCourier size={30} />}</span>
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
            <AudioHint segments={[p(course.reminders ? 'pas_coursier' : 'course')]} auto={false} />
          </div>
          {!course.reminders && <Countdown deadline={courseDeadline(course)} />}
          <OnlineCount role="courier" />
          <motion.button
            type="button"
            className={`btn btn-wide${course.reminders ? ' btn-primary' : ''}`}
            whileTap={{ scale: 0.95 }}
            transition={spring}
            disabled={busy}
            onClick={() => {
              void playSound('tap')
              void act(() => sellerDelivers({ courseId: course.id }), [p('saisir_code')])
            }}
          >
            <IconSeller size={28} /> Je livre
          </motion.button>
        </div>
      )}

      {course?.mode === 'seller' && course.status === 'piece_recuperee' && (
        <div className="seller-delivery">
          {/* Il apporte lui-même : sa boutique est cochée, il roule avec la pièce vers l'atelier. */}
          <CourseRoute
            from={{ place: course.pickupPlace }}
            to={{ name: course.repairerName, photoUrl: repairer?.photoUrl, place: course.dropoffPlace }}
            leg="dropoff"
            partId={course.partId}
            traveler="seller"
          />
          <CodeEntry courseId={course.id} amount={course.amountToCollect} onDelivered={() => {}} />
        </div>
      )}

      {course?.courierUid && courier && course.status === 'prise' && (
        <div className="courier-coming">
          <Avatar url={courier.photoUrl} large />
          <b>{courier.name}</b>
          <AudioHint segments={[p('vient'), { name: course.courierUid }]} auto={false} />
          <motion.button
            type="button"
            className="btn btn-primary"
            whileTap={{ scale: 0.94 }}
            transition={spring}
            disabled={busy}
            onClick={() => {
              void playSound('tap')
              void act(() => confirmPickup({ courseId: course.id }), [p('remis')])
            }}
          >
            <IconCheck size={26} /> Remis
          </motion.button>
        </div>
      )}

      {course?.status === 'livree' && (
        <div className="courier-coming">
          <div className="amount">
            {course.piecePrice.toLocaleString('fr-FR')} <small>F</small>
          </div>
          <AudioHint segments={[p('livree'), { amount: course.piecePrice }]} auto={false} />
          <motion.button
            type="button"
            className="btn btn-primary"
            whileTap={{ scale: 0.94 }}
            transition={spring}
            disabled={busy}
            onClick={() => act(() => confirmPayment({ courseId: course.id }), [p('recu')])}
          >
            <IconCheck size={26} /> Argent reçu
          </motion.button>
        </div>
      )}
    </div>
  )
}

/** Temps restant avant l'action automatique : barre qui se vide (transform seulement, §7.3 bis).
 * Le temps restant est posé hors rendu (effet) ; key={deadline} relance l'animation à chaque relance. */
function Countdown({ deadline }: { deadline: number | null }) {
  const bar = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el || !deadline) return
    const left = Math.max(0, deadline - Date.now())
    el.style.setProperty('--from', String(Math.min(1, left / COURIER_WAIT_MS)))
    el.style.setProperty('--left', `${left}ms`)
    el.style.animationDuration = `${left}ms`
  }, [deadline])
  if (!deadline) return null
  return (
    <div className="countdown" aria-hidden="true">
      <span key={deadline} ref={bar} />
    </div>
  )
}
