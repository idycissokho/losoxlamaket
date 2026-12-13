// Pièce vendue : coursier qui vient (photo + nom), remise, puis argent reçu (§5.1 Boutiquier, §11).
import { useState } from 'react'
import { motion } from 'motion/react'
import { announce } from '../../lib/audio'
import { confirmPayment, confirmPickup, useCourse, useUser } from '../../lib/courses'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { Avatar } from '../../components/Avatar'
import { PartIcon } from '../../components/PartIcon'
import { StatusPill } from '../../components/StatusPill'
import { IconCheck, IconPlace } from '../../components/icons'
import { spring } from '../../motion/variants'

export function PrepareCard({ request: r }: { request: PartRequest }) {
  const { value: course } = useCourse(r.courseId)
  const { value: courier } = useUser(course?.courierUid)
  const [busy, setBusy] = useState(false)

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
      <div className="prepare-top">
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
