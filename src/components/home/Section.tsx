// Titre de section : icône + 1 à 2 mots + nombre + voix wolof, et « Tout voir » à droite si besoin.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Segment } from '../../lib/audio'
import { AudioHint } from '../AudioHint'

interface Props {
  icon: ReactNode
  title: string
  count?: number
  voice: Segment[]
  more?: string
  tone?: 'gold' | 'ok' | 'wait' | 'move'
  /** Ancre (les tuiles de l'accueil y font défiler). */
  id?: string
  children: ReactNode
}

export function Section({ icon, title, count, voice, more, tone = 'gold', id, children }: Props) {
  return (
    <section id={id} className={`home-section tone-${tone}`} aria-label={title}>
      <div className="home-section-head">
        <span className="home-section-icon">{icon}</span>
        <h2>{title}</h2>
        {count !== undefined && count > 0 && <span className="count-badge">{count}</span>}
        <AudioHint segments={voice} auto={false} />
        {more && (
          <Link to={more} className="see-all" aria-label="Tout voir">
            Tout voir ›
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
