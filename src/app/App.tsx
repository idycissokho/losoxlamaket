// Routes et garde par rôle.
import { useCallback, useState, type ReactNode } from 'react'
import { AnimatePresence } from 'motion/react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { SessionProvider, useSession } from './session'
import { Splash, SPLASH_KEY } from './Splash'
import { SubtitleBar } from '../components/SubtitleBar'
import { Welcome } from '../features/auth/Welcome'
import { PhoneLogin } from '../features/auth/PhoneLogin'
import { ProfileWizard } from '../features/auth/ProfileWizard'
import { ProfilePage } from '../features/auth/ProfilePage'
import { IdentifyPlaceholder } from '../features/identify/IdentifyPlaceholder'
import { RepairerHome } from '../features/request/RepairerHome'
import { SellerHome } from '../features/seller/SellerHome'
import { CourierHome } from '../features/courier/CourierHome'
import { AdminHome } from '../features/admin/AdminHome'

export default function App() {
  const [splash, setSplash] = useState(() => !sessionStorage.getItem(SPLASH_KEY))
  const done = useCallback(() => setSplash(false), [])
  return (
    <SessionProvider>
      <BrowserRouter>
        <AnimatePresence mode="wait">{splash ? <Splash key="splash" onDone={done} /> : <AppRoutes key="app" />}</AnimatePresence>
        <SubtitleBar />
      </BrowserRouter>
    </SessionProvider>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {/* Identification : accessible sans compte */}
      <Route path="/identifier" element={<IdentifyPlaceholder />} />
      <Route
        path="/connexion"
        element={
          <Guest>
            <PhoneLogin />
          </Guest>
        }
      />
      <Route
        path="/inscription"
        element={
          <NeedsProfile>
            <ProfileWizard />
          </NeedsProfile>
        }
      />
      <Route
        path="/profil"
        element={
          <Member>
            <ProfilePage />
          </Member>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function Loading() {
  return (
    <main className="screen screen-center">
      <div className="dots">
        <span />
        <span />
        <span />
      </div>
    </main>
  )
}

function Home() {
  const { loading, user, profile } = useSession()
  if (loading) return <Loading />
  if (!user) return <Welcome />
  if (!profile) return <Navigate to="/inscription" replace />
  switch (profile.role) {
    case 'repairer':
      return <RepairerHome />
    case 'seller':
      return <SellerHome />
    case 'courier':
      return <CourierHome />
    case 'admin':
      return <AdminHome />
  }
}

function Guest({ children }: { children: ReactNode }) {
  const { loading, user } = useSession()
  if (loading) return <Loading />
  return user ? <Navigate to="/" replace /> : children
}

function NeedsProfile({ children }: { children: ReactNode }) {
  const { loading, user, profile } = useSession()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/connexion" replace />
  return profile ? <Navigate to="/" replace /> : children
}

function Member({ children }: { children: ReactNode }) {
  const { loading, user, profile } = useSession()
  if (loading) return <Loading />
  return user && profile ? children : <Navigate to="/" replace />
}
