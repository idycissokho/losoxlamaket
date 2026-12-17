// Tableau de bord admin : tout le système en direct, qui fait quoi et quand (décision du porteur, déc. 2026).
// Écran large : menu à gauche ; téléphone : onglets en haut qui défilent.
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, Link } from 'react-router'
import { useSession } from '../../app/session'
import { Logo } from '../../components/Logo'
import { IconBell, IconBolt, IconCourier, IconHistory, IconHome, IconLogout, IconMic, IconPhone, IconUser } from '../../components/icons'
import type { Course } from '../../lib/courses'
import type { PartRequest } from '../../lib/requests'
import { useCourses, useEvents, useNow, useRequests, useUsers, type DashEvent, type Person } from './data'
import { Overview } from './Overview'
import { Live } from './Live'
import { Transactions } from './Transactions'
import { Users } from './Users'
import { Couriers } from './Couriers'
import { Settings } from './Settings'
import { Catalog } from './Catalog'
import { VOICE_ENABLED } from '../../lib/features'
import './dashboard.css'

export const WINDOW_DAYS = 30

interface Dash {
  users: Person[]
  usersById: Map<string, Person>
  requests: PartRequest[]
  requestsById: Map<string, PartRequest>
  courses: Course[]
  coursesByRequest: Map<string, Course>
  events: DashEvent[]
  ready: boolean
  now: number
}
const Ctx = createContext<Dash | null>(null)
export function useDash(): Dash {
  const d = useContext(Ctx)
  if (!d) throw new Error('useDash hors du tableau de bord')
  return d
}

function DashProvider({ children }: { children: ReactNode }) {
  const users = useUsers()
  const requests = useRequests(WINDOW_DAYS)
  const courses = useCourses(WINDOW_DAYS)
  const events = useEvents(400)
  const now = useNow(15_000)
  const value = useMemo<Dash>(
    () => ({
      users: users.rows,
      usersById: new Map(users.rows.map((u) => [u.id, u])),
      requests: requests.rows,
      requestsById: new Map(requests.rows.map((r) => [r.id, r])),
      courses: courses.rows,
      coursesByRequest: new Map(courses.rows.map((c) => [c.requestId, c])),
      events: events.rows,
      ready: users.ready && requests.ready && courses.ready,
      now,
    }),
    [users, requests, courses, events, now],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

const NAV = [
  { to: '/admin', end: true, label: "Vue d'ensemble", Icon: IconHome },
  { to: '/admin/direct', label: 'En direct', Icon: IconBell },
  { to: '/admin/transactions', label: 'Transactions', Icon: IconHistory },
  { to: '/admin/utilisateurs', label: 'Utilisateurs', Icon: IconUser },
  { to: '/admin/coursiers', label: 'Coursiers', Icon: IconCourier },
  { to: '/admin/catalogue', label: 'Catalogue', Icon: IconPhone },
  { to: '/admin/reglages', label: 'Réglages', Icon: IconBolt },
]

export function Dashboard() {
  const { profile, logout } = useSession()
  return (
    <DashProvider>
      <div className="db">
        <aside className="db-side">
          <Link to="/admin" className="db-brand">
            <Logo size={34} />
            <span>
              <b>PièceVite</b>
              <small>Tableau de bord</small>
            </span>
          </Link>
          <nav className="db-nav">
            {NAV.map(({ to, end, label, Icon }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'db-link is-active' : 'db-link')}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
            {VOICE_ENABLED && (
              <>
                <span className="db-nav-sep" />
                <Link to="/admin/voix" className="db-link">
                  <IconMic size={20} />
                  <span>Voix</span>
                </Link>
              </>
            )}
          </nav>
          <div className="db-me">
            <span>
              <b>{profile?.name}</b>
              <small>{profile?.email || profile?.phone}</small>
            </span>
            <button type="button" className="db-icon-btn" aria-label="Se déconnecter" title="Se déconnecter" onClick={() => void logout()}>
              <IconLogout size={20} />
            </button>
          </div>
        </aside>
        <main className="db-main">
          <Routes>
            <Route index element={<Overview />} />
            <Route path="direct" element={<Live />} />
            <Route path="transactions" element={<Transactions />} />
            <Route path="utilisateurs" element={<Users />} />
            <Route path="coursiers" element={<Couriers />} />
            <Route path="catalogue" element={<Catalog />} />
            <Route path="reglages" element={<Settings />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </DashProvider>
  )
}

/** En-tête de page : titre, sous-titre, actions à droite. */
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="db-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="db-head-actions">{children}</div>}
    </header>
  )
}

export function Loading() {
  return (
    <div className="dots">
      <span />
      <span />
      <span />
    </div>
  )
}
