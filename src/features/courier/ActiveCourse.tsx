// Course en cours : « Prendre à Place 32 → Livrer à Place 14 » en très gros (§9 bis),
// puis montant à encaisser et saisie du code à 4 chiffres (§11).
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { announce } from '../../lib/audio'
import { deliverCourse, useCourse, useUser } from '../../lib/courses'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { Avatar } from '../../components/Avatar'
import { NumPad } from '../../components/NumPad'
import { PartIcon } from '../../components/PartIcon'
import { IconPlace, IconSeller, IconRepairer } from '../../components/icons'

const CODE_LEN = 4

export function ActiveCourse({ courseId, onDelivered }: { courseId: string; onDelivered: (amount: number) => void }) {
  const { value: course } = useCourse(courseId)
  const { value: seller } = useUser(course?.sellerUid)
  const { value: repairer } = useUser(course?.repairerUid)
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(0)
  const [busy, setBusy] = useState(false)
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

  const submit = async (value: string) => {
    setBusy(true)
    try {
      const res = await deliverCourse({ courseId, code: value })
      if (res.ok) {
        void announce([p('codeok'), { amount: res.amountToCollect }], { alarm: 'delivered' })
        onDelivered(res.amountToCollect)
      } else {
        setWrong((n) => n + 1)
        setCode('')
        void announce([p('codeko')], { alarm: 'error' })
      }
    } catch (e) {
      console.error('[courier] livraison', e)
      setCode('')
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const onCode = (v: string) => {
    setCode(v)
    if (v.length === CODE_LEN) void submit(v)
  }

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
        <div className="collect">
          <div className="card collect-amount">
            <span className="label">Encaisser</span>
            <div className="amount">
              {course.amountToCollect.toLocaleString('fr-FR')} <small>F</small>
            </div>
          </div>
          <div className="step-head">
            <h2 className="title">Code</h2>
            <AudioHint segments={[p('saisir_code')]} />
          </div>
          <div key={wrong} className={`delivery-code${wrong ? ' shake' : ''}`}>
            {Array.from({ length: CODE_LEN }, (_, i) => (
              <motion.span
                key={i}
                className={`delivery-digit${wrong ? ' is-wrong' : ''}`}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.08, duration: 0.2 }}
              >
                {code[i] ?? ''}
              </motion.span>
            ))}
          </div>
          <NumPad value={code} onChange={onCode} maxLength={CODE_LEN} />
          {busy && (
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
