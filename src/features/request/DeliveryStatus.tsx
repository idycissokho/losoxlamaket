// Côté réparateur, entre l'acceptation et l'arrivée d'un coursier : le boutiquier choisit (60 s),
// coursier recherché / relancé, ou le boutiquier apporte lui-même la pièce. Couleur + icône + voix (§6).
import { useEffect, useRef } from 'react'
import { announce } from '../../lib/audio'
import { useCourse, useCourseTick } from '../../lib/courses'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'
import { AudioHint } from '../../components/AudioHint'
import { IconCourier, IconHourglass, IconSeller } from '../../components/icons'
import { OnlineCount } from '../../components/OnlineCount'

export function DeliveryStatus({ request }: { request: PartRequest }) {
  const { value: course } = useCourse(request.courseId)
  useCourseTick(course)

  // Annonces : une fois quand le boutiquier part livrer, une fois par relance faute de coursier.
  const said = useRef<{ seller: boolean; reminders: number } | null>(null)
  useEffect(() => {
    if (!course) return
    if (!said.current) {
      said.current = { seller: course.mode === 'seller', reminders: course.reminders ?? 0 }
      return
    }
    if (course.mode === 'seller' && !said.current.seller) {
      said.current.seller = true
      void announce([p('boutiquier_livre'), { amount: course.amountToCollect }], { alarm: 'course' })
    }
    const n = course.reminders ?? 0
    if (n > said.current.reminders && course.status === 'ouverte') void announce([p('pas_coursier')], { alarm: 'course' })
    said.current.reminders = n
  }, [course])

  if (!course || course.courierUid) return null

  if (course.mode === 'seller') {
    return (
      <div className="card delivery-status is-seller">
        <IconSeller size={36} />
        <div className="delivery-status-text">
          <b>{course.sellerName}</b>
          <span className="pay-amount">
            {course.amountToCollect.toLocaleString('fr-FR')} <small>F</small>
          </span>
        </div>
        <AudioHint segments={[p('boutiquier_livre'), { amount: course.amountToCollect }]} auto={false} />
      </div>
    )
  }
  if (course.status === 'a_choisir') {
    return (
      <div className="card delivery-status is-wait">
        <IconHourglass size={36} />
        <div className="delivery-status-text">
          <b>{course.sellerName}</b>
          <span className="label">
            <IconSeller size={20} /> / <IconCourier size={20} />
          </span>
        </div>
        <AudioHint segments={[p('boutiquier_choisit')]} auto={false} />
      </div>
    )
  }
  if (course.status === 'ouverte') {
    const late = !!course.reminders
    return (
      <div className={`card delivery-status ${late ? 'is-wait' : 'is-move'}`}>
        {late ? <IconHourglass size={36} /> : <IconCourier size={36} />}
        <div className="dots">
          <span />
          <span />
          <span />
        </div>
        <AudioHint segments={[p(late ? 'pas_coursier' : 'course')]} auto={false} />
        <OnlineCount role="courier" />
      </div>
    )
  }
  return null
}
