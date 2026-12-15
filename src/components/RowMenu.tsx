// Menu « ⋯ » discret d'une ligne (à côté du statut) : actions sur la demande / la course, ici « Supprimer ».
// Le bouton est dans la ligne (un lien) : il bloque le toucher pour ne pas ouvrir la page ; la liste
// s'ouvre au-dessus de tout (portail), sous les trois points.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { playSound } from '../lib/sounds'
import { IconDots } from './icons'

export interface RowAction {
  label: string
  icon: ReactNode
  danger?: boolean
  run: () => void | Promise<void>
}

export function RowMenu({ actions }: { actions: RowAction[] }) {
  const btn = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [pos])
  if (!actions.length) return null
  const stop = (e: React.SyntheticEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="row-menu-btn"
        aria-label="Actions"
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={(e) => {
          stop(e)
          const r = btn.current!.getBoundingClientRect()
          setPos(pos ? null : { top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) })
          void playSound('tap')
        }}
      >
        <IconDots size={22} />
      </button>
      {createPortal(
        <AnimatePresence>
          {pos && (
            // Les clics d'un portail remontent quand même jusqu'au lien de la ligne (arbre React) : on les arrête ici.
            <div key="menu" onClick={stop}>
              <div className="row-menu-scrim" onClick={() => setPos(null)} />
              <motion.div
                role="menu"
                className="row-menu"
                style={{ top: pos.top, right: pos.right }}
                initial={{ opacity: 0, scale: 0.92, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                {actions.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    role="menuitem"
                    className={`row-menu-item${a.danger ? ' is-danger' : ''}`}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      try {
                        await a.run()
                      } catch (e) {
                        console.error('[menu]', e)
                        void playSound('error')
                      } finally {
                        setBusy(false)
                        setPos(null)
                      }
                    }}
                  >
                    {a.icon}
                    {a.label}
                  </button>
                ))}
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
