// Carte du haut de chaque accueil, comme la carte d'Orange Money / Wave : qui je suis (rôle, nom, place),
// le chiffre du jour, et à droite le carré « Photo » (à la place du QR code) qui ouvre la recherche par photo.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import type { Segment } from '../../lib/audio'
import { IconCamera, IconPlace, IconUser } from '../icons'
import { RoleDot } from '../RoleBadge'
import { ROLE_META } from '../roleMeta'

interface Props {
  /** Grand chiffre (montant ou nombre). */
  value: string
  unit?: string
  /** 1 à 3 mots au-dessus du chiffre. */
  label: string
  /** Petite icône + nombre à côté (ex. ✓ 3 livraisons). */
  side?: ReactNode
  /** Gardé pour la version avec les vraies voix wolof (bouton haut-parleur retiré). */
  voice?: Segment[]
  /** Bouton sous la carte (ex. Disponible du coursier). */
  action?: ReactNode
}

export function DayCard({ value, unit, label, side, action }: Props) {
  const { profile } = useSession()
  if (!profile) return null
  const meta = ROLE_META[profile.role]
  return (
    <section className="day-card" style={{ ['--role' as string]: meta.color }} aria-label={meta.label}>
      <div className="day-body">
        <Link to="/profil" className="day-who" aria-label={`Profil : ${meta.label}, ${profile.name}`}>
          <span className="day-avatar">
            {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : <IconUser size={20} />}
            <span className="day-dot">
              <RoleDot role={profile.role} size={16} />
            </span>
          </span>
          <span className="day-names">
            <span className="day-role">{meta.label}</span>
            <span className="day-name">
              {profile.name}
              {profile.place && (
                <span className="day-place">
                  <IconPlace size={14} /> {profile.place}
                </span>
              )}
            </span>
          </span>
        </Link>
        <div className="day-figure">
          <span className="day-label">{label}</span>
          <span className="day-value">
            {value}
            {unit && <small> {unit}</small>}
            {side && <span className="day-side">{side}</span>}
          </span>
        </div>
      </div>
      <Link to="/identifier?camera=1" className="day-scan" aria-label="Photo : trouver un téléphone">
        <IconCamera size={34} />
        <span>Photo</span>
      </Link>
      {action && <div className="day-action">{action}</div>}
    </section>
  )
}
