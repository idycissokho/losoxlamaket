// Profil : photo, nom, place, installer, se déconnecter.
import { motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { p } from '../../lib/phrases'
import { Header } from '../../components/Header'
import { InstallButton } from '../../components/InstallButton'
import { NotifyButton } from '../../components/NotifyButton'
import { AudioHint } from '../../components/AudioHint'
import { IconCourier, IconLogout, IconPlace, IconRepairer, IconSeller, IconSpeaker, IconUser } from '../../components/icons'

const ROLE_ICON = { repairer: IconRepairer, seller: IconSeller, courier: IconCourier, admin: IconUser }

export function ProfilePage() {
  const { profile, user, logout } = useSession()
  const nav = useNavigate()
  if (!profile || !user) return null
  const RoleIcon = ROLE_ICON[profile.role]
  return (
    <>
      <Header back="/" profile={false} />
      <main className="screen">
        <div className="profile-card card">
          <div className="avatar-big">{profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : <IconUser size={64} />}</div>
          <div className="profile-name">
            <RoleIcon size={30} className="gold-text" />
            <span className="title">{profile.name}</span>
            {profile.hasVoiceName && (
              <button type="button" className="btn btn-icon" aria-label="Écouter mon nom" onClick={() => announce([{ name: user.uid }])}>
                <IconSpeaker size={24} className="gold-text" />
              </button>
            )}
          </div>
          <div className="profile-place">
            <IconPlace size={28} className="gold-text" /> <span className="place-num">{profile.place}</span>
          </div>
          <div className="label">{profile.phone}</div>
        </div>
        <div className="step-head">
          <InstallButton />
          <AudioHint segments={[p('installer')]} auto={false} />
        </div>
        <NotifyButton />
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
