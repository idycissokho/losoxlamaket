// Suivi de la course côté réparateur : coursier assigné (photo, nom), livraison, note (§5.1 Réparateur).
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { FirebaseError } from 'firebase/app'
import { announce } from '../../lib/audio'
import { rateCourier, useUser } from '../../lib/courses'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { Avatar } from '../../components/Avatar'
import { Stars } from '../../components/Stars'
import { IconCheck, IconCourier } from '../../components/icons'

export function CourierTrack({ request }: { request: PartRequest }) {
  const { value: courier } = useUser(request.courierUid)
  const prev = useRef(request.status)
  const [stars, setStars] = useState(0)
  const [rated, setRated] = useState(false)

  useEffect(() => {
    if (prev.current === request.status) return
    prev.current = request.status
    if (request.status === 'course_prise' && request.courierUid)
      void announce([p('vient'), { name: request.courierUid }], { alarm: 'course' })
    if (request.status === 'livree') void announce([p('livree')], { alarm: 'delivered' })
  }, [request.status, request.courierUid])

  const delivered = request.status === 'livree' || request.status === 'cloturee'

  const rate = async (n: number) => {
    setStars(n)
    try {
      await rateCourier({ courseId: request.courseId!, stars: n })
      setRated(true)
      void playSound('success')
    } catch (e) {
      if (e instanceof FirebaseError && e.code === 'functions/already-exists') return setRated(true)
      console.error('[request] note', e)
      void announce([p('erreur')], { alarm: 'error' })
    }
  }

  return (
    <div className="card courier-track">
      <div className="courier-row">
        <Avatar url={courier?.photoUrl} large />
        <div className="request-info">
          <b>{courier?.name ?? '…'}</b>
          {courier?.courier?.rating ? <span className="label">★ {courier.courier.rating}</span> : null}
        </div>
        {delivered ? (
          <span className="check-small">
            <IconCheck size={26} />
          </span>
        ) : (
          <motion.span className="move-text" animate={{ x: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 1 }}>
            <IconCourier size={36} />
          </motion.span>
        )}
        {request.courierUid && <AudioHint segments={[p('vient'), { name: request.courierUid }]} auto={false} />}
      </div>
      {delivered && request.courseId && (
        <div className="rate">
          {rated ? <IconCheck size={30} className="ok-text" /> : <AudioHint segments={[p('noter')]} auto={false} />}
          <Stars value={stars} onChange={rate} disabled={rated} />
        </div>
      )}
    </div>
  )
}
