// Carte du haut de chaque accueil, comme le solde de Wave : qui je suis (rôle, nom, place)
// et le chiffre du jour en très gros. Toucher le haut → profil.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import type { Segment } from '../../lib/audio'
import { AudioHint } from '../AudioHint'
import { IconPlace, IconUser } from '../icons'
import { RoleDot } from '../RoleBadge'
import { ROLE_META } from '../roleMeta'

interface Props {
  /** Grand chiffre (montant ou nombre). */
  value: string
  unit?: string
  /** 1 à 3 mots sous le chiffre. */
  label: string
  /** Petite icône + nombre à côté (ex. ✓ 3 livraisons). */
  side?: ReactNode
  voice: Segment[]
  /** Bouton dans la carte (ex. Disponible du coursier). */
  action?: ReactNode
}

export function DayCard({ value, unit, label, side, voice, action }: Props) {
  const { profile } = useSession()
  if (!profile) return null
  const meta = ROLE_META[profile.role]
  return (
    <section className="day-card" style={{ ['--role' as string]: meta.color }} aria-label={meta.label}>
      <div className="day-top">
        <Link to="/profil" className="day-who" aria-label={`Profil : ${meta.label}, ${profile.name}`}>
          <span className="day-avatar">
            {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : <IconUser size={26} />}
            <span className="day-dot">
              <RoleDot role={profile.role} size={22} />
            </span>
          </span>
          <span className="day-names">
            <span className="day-role">{meta.label}</span>
            <span className="day-name">
              {profile.name}
              {profile.place && (
                <span className="day-place">
                  <IconPlace size={16} /> {profile.place}
                </span>
              )}
            </span>
          </span>
        </Link>
        <AudioHint segments={[meta.phrase]} auto={false} />
      </div>
      <div className="day-figure">
        <span className="day-value-wrap">
          <span className="day-label">{label}</span>
          <span className="day-value">
            {value}
            {unit && <small> {unit}</small>}
          </span>
        </span>
        {side && <span className="day-side">{side}</span>}
        <AudioHint segments={voice} auto={false} />
      </div>
      {action}
    </section>
  )
}
