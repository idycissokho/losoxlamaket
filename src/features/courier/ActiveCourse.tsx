// Course en cours : « Prendre à Place 32 → Livrer à Place 14 » en très gros (§9 bis),
// puis montant à encaisser et saisie du code à 4 chiffres (§11).
import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { announce } from '../../lib/audio'
import { useCourse, useUser } from '../../lib/courses'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { Avatar } from '../../components/Avatar'
import { CodeEntry } from '../../components/CodeEntry'
import { PartIcon } from '../../components/PartIcon'
import { IconPlace, IconSeller, IconRepairer } from '../../components/icons'

export function ActiveCourse({ courseId, onDelivered }: { courseId: string; onDelivered: (amount: number) => void }) {
  const { value: course } = useCourse(courseId)
  const { value: seller } = useUser(course?.sellerUid)
  const { value: repairer } = useUser(course?.repairerUid)
  const announcedFor = useRef<string | null>(null)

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
      <div className="route">
        <div className={`route-stop${pickedUp ? ' is-done' : ' is-current'}`}>
          <IconSeller size={30} />
          <Avatar url={seller?.photoUrl} />
          <div className="route-text">
            <span className="label">{course.sellerName}</span>
            <span className="route-place">
              <IconPlace size={30} /> {course.pickupPlace}
            </span>
          </div>
          <AudioHint segments={[p('demci'), { name: course.sellerUid }, p('bereb'), { digits: course.pickupPlace }]} auto={false} />
        </div>
        <motion.div className="route-arrow" animate={{ y: [0, 6, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} aria-hidden="true">
          ↓
        </motion.div>
        <div className={`route-stop${pickedUp ? ' is-current' : ''}`}>
          <IconRepairer size={30} />
          <Avatar url={repairer?.photoUrl} />
          <div className="route-text">
            <span className="label">{course.repairerName}</span>
            <span className="route-place">
              <IconPlace size={30} /> {course.dropoffPlace}
            </span>
          </div>
          <AudioHint segments={[p('yobbu'), { name: course.repairerUid }, p('bereb'), { digits: course.dropoffPlace }]} auto={false} />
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
