// Suivi d'une vente, étape par étape (traçabilité) : icône + heure, cochée en vert quand c'est fait.
// Même dessin pour le réparateur, le boutiquier et le coursier.
import type { CourseStatus } from '../lib/courses'
import { courseSteps, fmtTime, type CourseLike } from '../lib/courseSteps'
import { IconBell, IconCheck, IconClose, IconCourier, IconHourglass, IconSeller } from './icons'

const ICONS = { bell: IconBell, check: IconCheck, courier: IconCourier, close: IconClose, seller: IconSeller }

export function CourseTimeline({ course }: { course: CourseLike }) {
  const steps = courseSteps(course)
  const next = steps.findIndex((s) => !s.done)
  return (
    <ol className="timeline" aria-label="Suivi">
      {steps.map((s, i) => {
        const state = s.key === 'none' ? 'is-no' : s.done ? 'is-done' : i === next ? 'is-next' : 'is-todo'
        const Icon = !s.done && i === next ? IconHourglass : ICONS[s.icon]
        return (
          <li key={s.key} className={`timeline-step ${state}`}>
            <span className="timeline-dot" aria-hidden="true">
              <Icon size={20} />
            </span>
            <span className="timeline-label">{s.label}</span>
            <span className="timeline-time">{fmtTime(s.at, false)}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** Pastille de statut d'une course (couleur + icône + mot). */
const COURSE_META: Record<CourseStatus, { label: string; color: string; Icon: typeof IconCheck }> = {
  a_choisir: { label: 'Acceptée', color: 'var(--wait)', Icon: IconHourglass },
  ouverte: { label: 'Coursier…', color: 'var(--move)', Icon: IconCourier },
  sans_coursier: { label: 'Sans coursier', color: 'var(--no)', Icon: IconClose },
  prise: { label: 'En route', color: 'var(--move)', Icon: IconCourier },
  piece_recuperee: { label: 'Pièce prise', color: 'var(--move)', Icon: IconSeller },
  livree: { label: 'Livrée', color: 'var(--ok)', Icon: IconCheck },
  cloturee: { label: 'Payée', color: 'var(--ok)', Icon: IconCheck },
}

export function CourseStatusPill({ status }: { status: CourseStatus }) {
  const { label, color, Icon } = COURSE_META[status] ?? COURSE_META.a_choisir
  return (
    <span className="status-pill" style={{ ['--st' as string]: color }}>
      <span className="status-pill-inner">
        <Icon size={18} />
        {label}
      </span>
    </span>
  )
}
