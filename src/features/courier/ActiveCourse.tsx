// Course en cours : trajet visuel boutique (Place 32) ── coursier ──▶ atelier (Place 14) en très gros (§9 bis),
// puis montant à encaisser et saisie du code à 4 chiffres (§11).
import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { announce } from '../../lib/audio'
import { courierSync, useCourse, useUser } from '../../lib/courses'
import { useSession } from '../../app/session'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { CodeEntry } from '../../components/CodeEntry'
import { PartIcon } from '../../components/PartIcon'
import { CourseRoute } from '../../components/CourseRoute'
import { IconSeller } from '../../components/icons'

export function ActiveCourse({ courseId, onDelivered }: { courseId: string; onDelivered: (amount: number) => void }) {
  const { value: course, ready } = useCourse(courseId)
  const { value: seller } = useUser(course?.sellerUid)
  const { value: repairer } = useUser(course?.repairerUid)
  const announcedFor = useRef<string | null>(null)
  const { user } = useSession()

  // Course qui n'est plus la sienne, finie ou effacée : le serveur la retire, il revoit les courses ouvertes.
  const stale = ready && (!course || course.courierUid !== user?.uid || !['prise', 'piece_recuperee'].includes(course.status))
  useEffect(() => {
    if (!stale) return
    void courierSync({}).catch((e) => console.warn('[coursier] sync', e))
  }, [stale])

  // Annonce à chaque étape : « Demal ci … bërëb … » puis « Yóbbu ko ci … bërëb … ».
  useEffect(() => {
    if (!course || announcedFor.current === course.status) return
    announcedFor.current = course.status
    if (course.status === 'prise') void announce([p('demci'), { name: course.sellerUid }, p('bereb'), { digits: course.pickupPlace }])
    if (course.status === 'piece_recuperee')
      void announce([p('yobbu'), { name: course.repairerUid }, p('bereb'), { digits: course.dropoffPlace }], { alarm: 'success' })
  }, [course])

  if (!course) {
    return (
      <div className="dots">
        <span />
        <span />
        <span />
      </div>
    )
  }

  const pickedUp = course.status === 'piece_recuperee'

  return (
    <div className="active-course">
      <div className="card course-route-card">
        <CourseRoute
          from={{ name: course.sellerName, photoUrl: seller?.photoUrl, place: course.pickupPlace }}
          to={{ name: course.repairerName, photoUrl: repairer?.photoUrl, place: course.dropoffPlace }}
          leg={pickedUp ? 'dropoff' : 'pickup'}
          partId={course.partId}
        />
        <div className="course-route-foot">
          {/* Étape en cours dite en wolof : « Demal ci … bërëb … » puis « Yóbbu ko ci … bërëb … ». */}
          <AudioHint
            segments={
              pickedUp
                ? [p('yobbu'), { name: course.repairerUid }, p('bereb'), { digits: course.dropoffPlace }]
                : [p('demci'), { name: course.sellerUid }, p('bereb'), { digits: course.pickupPlace }]
            }
            auto={false}
          />
        </div>
      </div>

      <div className="card course-part">
        <PartIcon part={course.partId} size={36} />
        <span>
          <b>{course.modelName}</b> · {PART_LABELS[course.partId] ?? course.partId}
        </span>
      </div>

      {!pickedUp ? (
        <div className="card waiting-card">
          <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }} className="gold-text">
            <IconSeller size={40} />
          </motion.span>
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        </div>
      ) : (
        <CodeEntry courseId={courseId} amount={course.amountToCollect} onDelivered={onDelivered} />
      )}
    </div>
  )
}
