// Barre du bas, comme Wave / Orange Money : 4 icônes toujours au même endroit.
// Accueil (ce qu'il faut faire maintenant) · Rechercher (photo / catalogue) · Historique · Profil.
import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import { motion } from 'motion/react'
import { useSession } from '../app/session'
import { playSound } from '../lib/sounds'
import { IconHistory, IconHome, IconSearch, IconUser } from './icons'

const TABS = [
  { to: '/', label: 'Accueil', Icon: IconHome },
  { to: '/rechercher', label: 'Rechercher', Icon: IconSearch },
  { to: '/historique', label: 'Historique', Icon: IconHistory },
  { to: '/profil', label: 'Profil', Icon: IconUser },
] as const
/** Les écrans « onglets » : partout ailleurs (parcours, détail) on garde le bouton retour. */
const TAB_PATHS = new Set(['/', '/rechercher', '/historique', '/profil', '/demandes'])

export function TabBar() {
  const { user, profile } = useSession()
  const { pathname } = useLocation()
  const show = !!user && !!profile && profile.role !== 'admin' && TAB_PATHS.has(pathname)
  const ref = useRef<HTMLElement>(null)

  // Hauteur réelle → --tabbar-h : les écrans et le bandeau wolof se placent au-dessus.
  useEffect(() => {
    const root = document.documentElement
    const el = ref.current
    if (!show || !el) {
      root.style.setProperty('--tabbar-h', '0px')
      return
    }
    const set = () => root.style.setProperty('--tabbar-h', `${el.offsetHeight}px`)
    set()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      root.style.setProperty('--tabbar-h', '0px')
    }
  }, [show])

  if (!show) return null
  return (
    <nav className="tabbar" ref={ref} aria-label="Navigation">
      {TABS.map(({ to, label, Icon }) => {
        const active = to === '/historique' ? pathname === '/historique' || pathname === '/demandes' : pathname === to
        return (
          <NavLink key={to} to={to} className={`tab${active ? ' is-active' : ''}`} onClick={() => void playSound('tap')}>
            {active && <motion.span layoutId="tab-pill" className="tab-pill" transition={{ duration: 0.2 }} />}
            <Icon size={26} />
            <span className="tab-label">{label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}
