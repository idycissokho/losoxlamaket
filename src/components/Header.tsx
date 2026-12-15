// En-tête blanc souligné d'or : retour, logo calé à gauche, roue « Réglages » (rôle, état en ligne, profil).
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { InstallBanner } from './InstallBanner'
import { IconBack } from './icons'
import { Logo } from './Logo'
import { SettingsButton } from './SettingsButton'

export function Header({ back }: { back?: boolean | string }) {
  const nav = useNavigate()
  const ref = useRef<HTMLElement>(null)
  // Hauteur réelle de l'en-tête (avec ou sans bandeau « Installer ») → --header-h pour .screen.
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const root = document.documentElement
    const ro = new ResizeObserver(() => root.style.setProperty('--header-h', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--header-h')
    }
  }, [])
  return (
    <header className="app-header" ref={ref}>
      <div className="app-header-side">
        {back && (
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Retour"
            onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}
          >
            <IconBack />
          </button>
        )}
      </div>
      <Logo size={32} withName />
      <div className="app-header-side app-header-right">
        {/* Roue « Réglages » (décision du porteur, déc. 2026) : remplace « En ligne » et le rond du profil.
            Bordure à la couleur du rôle, point d'état en ligne ; la feuille mène au profil. */}
        <SettingsButton />
      </div>
      <InstallBanner />
    </header>
  )
}
