// Profil : rôle en tête, puis une ligne par information (icône + valeur), installer, se déconnecter.
import { motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { p } from '../../lib/phrases'
import { Header, VoiceToggle } from '../../components/Header'
import { InstallButton } from '../../components/InstallButton'
import { NotifyButton } from '../../components/NotifyButton'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { RoleChip } from '../../components/RoleBadge'
import { ROLE_META } from '../../components/roleMeta'
import { useBrands } from '../../lib/catalog'
import {
  IconCheck,
  IconCourier,
  IconHourglass,
  IconLogout,
  IconPhone,
  IconPlace,
  IconSeller,
  IconSpeaker,
  IconUser,
} from '../../components/icons'

const COURIER_STATUS = {
  pending: { label: 'En attente', Icon: IconHourglass, color: 'var(--wait)' },
  active: { label: 'Validé', Icon: IconCheck, color: 'var(--ok)' },
  suspended: { label: 'Bloqué', Icon: IconHourglass, color: 'var(--no)' },
  refused: { label: 'Refusé', Icon: IconHourglass, color: 'var(--no)' },
} as const

export function ProfilePage() {
  const { profile, user, logout } = useSession()
  const nav = useNavigate()
  const { brands } = useBrands()
  if (!profile || !user) return null
  const meta = ROLE_META[profile.role]
  const courier = profile.courier ? COURIER_STATUS[profile.courier.status] : null
  return (
    <>
      <Header back="/" profile={false} />
      <main className="screen">
        <div className="profile-card card" style={{ borderColor: meta.color }}>
          <div className="avatar-big" style={{ borderColor: meta.color }}>
            {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : <IconUser size={64} />}
          </div>
          <div className="profile-name">
            <RoleChip role={profile.role} />
            <AudioHint segments={[meta.phrase]} auto={false} />
          </div>
          <div className="profile-name">
            <span className="title">{profile.name}</span>
            {profile.hasVoiceName && (
              <button type="button" className="btn btn-icon" aria-label="Écouter mon nom" onClick={() => announce([{ name: user.uid }])}>
                <IconSpeaker size={24} className="gold-text" />
              </button>
            )}
          </div>
          <ul className="profile-rows">
            {profile.place && (
              <li>
                <IconPlace size={28} className="gold-text" />
                <span className="profile-row-label">Place</span>
                <span className="place-num">{profile.place}</span>
              </li>
            )}
            <li>
              <IconPhone size={28} className="gold-text" />
              <span className="profile-row-label">Téléphone</span>
              <span className="profile-row-value">{profile.phone}</span>
            </li>
            {profile.role === 'seller' && (
              <li>
                <IconSeller size={28} className="gold-text" />
                <span className="profile-row-label">Marques</span>
                <span className="brand-row">
                  {brands
                    .filter((b) => profile.brands?.includes(b.id))
                    .map((b) => (
                      <BrandBadge key={b.id} brand={b} size={40} />
                    ))}
                </span>
              </li>
            )}
            {courier && (
              <li>
                <IconCourier size={28} className="gold-text" />
                <span className="profile-row-label">Compte</span>
                {/* Couleur sur l'icône seulement : le texte reste en --ink (AA). */}
                <span className="profile-row-value">
                  <courier.Icon size={22} style={{ color: courier.color }} /> {courier.label}
                </span>
              </li>
            )}
            {profile.courier?.status === 'active' && (
              <li>
                <IconCheck size={28} className="gold-text" />
                <span className="profile-row-label">Courses</span>
                <span className="place-num">{profile.courier.deliveries ?? 0}</span>
              </li>
            )}
          </ul>
        </div>
        <div className="step-head">
          <InstallButton />
          <AudioHint segments={[p('installer')]} auto={false} />
        </div>
        <NotifyButton />
        <VoiceToggle wide />
        <motion.button
          type="button"
          className="btn btn-wide logout-btn"
          whileTap={{ scale: 0.95 }}
          onClick={async () => {
            void announce([p('deconnexion')])
            await logout()
            nav('/', { replace: true })
          }}
        >
          <IconLogout size={28} /> Se déconnecter
        </motion.button>
      </main>
    </>
  )
}
