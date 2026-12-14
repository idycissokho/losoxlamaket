// Le rôle de l'utilisateur, visible d'un coup d'œil : couleur + icône + mot (+ voix wolof).
// RoleChip : pastille (en-tête, profil). RoleCard : bandeau « Vous êtes … » en haut de chaque accueil.
import { Link } from 'react-router'
import { useSession } from '../app/session'
import type { Role } from '../lib/types'
import { AudioHint } from './AudioHint'
import { IconPlace, IconUser } from './icons'
import { ROLE_META } from './roleMeta'

/** Rond de couleur du rôle avec son icône blanche. */
export function RoleDot({ role, size = 40 }: { role: Role; size?: number }) {
  const { Icon, color } = ROLE_META[role]
  return (
    <span className="role-dot" style={{ background: color, width: size, height: size }} aria-hidden="true">
      <Icon size={Math.round(size * 0.6)} />
    </span>
  )
}

/** Pastille : rond de couleur + nom du rôle. */
export function RoleChip({ role }: { role: Role }) {
  return (
    <span className="role-chip" style={{ borderColor: ROLE_META[role].color }}>
      <RoleDot role={role} size={36} />
      <span className="role-chip-label">{ROLE_META[role].label}</span>
    </span>
  )
}

/** Bandeau d'accueil : photo, rôle en gros, nom et place. Toucher → profil. */
export function RoleCard() {
  const { profile } = useSession()
  if (!profile) return null
  const meta = ROLE_META[profile.role]
  return (
    <div className="role-card" style={{ borderColor: meta.color }}>
      <Link to="/profil" className="role-card-link" aria-label={`Profil : ${meta.label}, ${profile.name}`}>
        <span className="role-card-avatar" style={{ borderColor: meta.color }}>
          {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : <IconUser size={30} />}
          <span className="role-card-dot">
            <RoleDot role={profile.role} size={26} />
          </span>
        </span>
        <span className="role-card-text">
          <span className="role-card-role">{meta.label}</span>
          <span className="role-card-who">
            <span className="role-card-name">{profile.name}</span>
            {profile.place && (
              <span className="role-card-place">
                <IconPlace size={18} className="gold-text" />
                {profile.place}
              </span>
            )}
          </span>
        </span>
      </Link>
      <AudioHint segments={[meta.phrase]} auto={false} />
    </div>
  )
}
