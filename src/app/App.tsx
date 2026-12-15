// Routes et garde par rôle.
import { useCallback, useState, type ReactNode, useEffect } from 'react'
import { AnimatePresence } from 'motion/react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { SessionProvider, useSession } from './session'
import type { Role } from '../lib/types'
import { Splash, SPLASH_KEY } from './Splash'
import { SellerDeal } from '../features/seller/SellerDeal'
import { CourierDelivery } from '../features/courier/CourierDelivery'
import { TabBar } from '../components/TabBar'
import { Welcome } from '../features/auth/Welcome'
import { PhoneLogin } from '../features/auth/PhoneLogin'
import { ProfileWizard } from '../features/auth/ProfileWizard'
import { ProfilePage } from '../features/auth/ProfilePage'
import { IdentifyScreen } from '../features/identify/IdentifyScreen'
import { RepairerHome } from '../features/request/RepairerHome'
import { RequestFlow } from '../features/request/RequestFlow'
import { RequestDetail } from '../features/request/RequestDetail'
import { SellerHome } from '../features/seller/SellerHome'
import { CourierHome } from '../features/courier/CourierHome'
import { Dashboard } from '../features/dashboard/Dashboard'
import { AdminLogin } from '../features/dashboard/AdminLogin'
import { SearchPage } from '../features/search/SearchPage'
import { VoiceAdmin } from '../features/admin/VoiceAdmin'
import { StatsPage } from '../features/admin/StatsPage'
import { CatalogAdmin } from '../features/admin/CatalogAdmin'
import { HistoryPage } from '../features/history/HistoryPage'
import { Toast } from '../components/Toast'
import { CourseDetail } from '../features/history/CourseDetail'

export default function App() {
  const [splash, setSplash] = useState(() => !sessionStorage.getItem(SPLASH_KEY))
  const done = useCallback(() => setSplash(false), [])
  return (
    <SessionProvider>
      <BrowserRouter>
        <AnimatePresence mode="wait">{splash ? <Splash key="splash" onDone={done} /> : <AppRoutes key="app" />}</AnimatePresence>
        <TabBar />
        <Toast />
      </BrowserRouter>
    </SessionProvider>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {/* Identification : accessible sans compte */}
      <Route path="/identifier" element={<IdentifyScreen />} />
      <Route path="/rechercher" element={<SearchPage />} />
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
      <Route
        path="/demande"
        element={
          <RoleOnly role="repairer">
            <RequestFlow />
          </RoleOnly>
        }
      />
      <Route
        path="/demandes"
        element={
          <RoleOnly role="repairer">
            <HistoryPage />
          </RoleOnly>
        }
      />
      <Route
        path="/demandes/:id"
        element={
          <Member>
            <RequestDetail />
          </Member>
        }
      />
      <Route
        path="/vente/:id"
        element={
          <RoleOnly role="seller">
            <SellerDeal />
          </RoleOnly>
        }
      />
      <Route
        path="/livraison/:id"
        element={
          <RoleOnly role="courier">
            <CourierDelivery />
          </RoleOnly>
        }
      />
      <Route
        path="/historique"
        element={
          <Member>
            <HistoryPage />
          </Member>
        }
      />
      <Route
        path="/courses/:id"
        element={
          <Member>
            <CourseDetail />
          </Member>
        }
      />
      <Route
        path="/admin/voix"
        element={
          <RoleOnly role="admin">
            <VoiceAdmin />
          </RoleOnly>
        }
      />
      <Route
        path="/admin/stats"
        element={
          <RoleOnly role="admin">
            <StatsPage />
          </RoleOnly>
        }
      />
      <Route
        path="/admin/catalogue"
        element={
          <RoleOnly role="admin">
            <CatalogAdmin />
          </RoleOnly>
        }
      />
      <Route path="/admin/*" element={<AdminGate />} />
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
      return <Navigate to="/admin" replace />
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

function RoleOnly({ role, children }: { role: Role; children: ReactNode }) {
  const { loading, profile } = useSession()
  if (loading) return <Loading />
  if (profile?.role === role) return children
  // Pages admin (voix, catalogue…) : sans être admin, on passe par la connexion e-mail + mot de passe.
  return <Navigate to={role === 'admin' ? '/admin' : '/'} replace />
}

/** /admin : le tableau de bord pour un admin, sinon la connexion par e-mail + mot de passe. */
function AdminGate() {
  const { loading, profile } = useSession()
  // Une fois la connexion affichée, elle reste montée pendant que la session se recharge (connexion,
  // refus) : sinon son message d'erreur disparaîtrait.
  const [loginShown, setLoginShown] = useState(false)
  const showLogin = !(profile?.role === 'admin') && (!loading || loginShown)
  useEffect(() => {
    if (showLogin) setLoginShown(true)
  }, [showLogin])
  if (profile?.role === 'admin') return <Dashboard />
  return showLogin ? <AdminLogin /> : <Loading />
}
