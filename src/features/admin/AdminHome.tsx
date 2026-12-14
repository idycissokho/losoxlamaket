// Administration (phase 5) : valider ou refuser les coursiers. Catalogue, voix, indicateurs : phase 8.
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { setCourierStatus, usePendingCouriers } from '../../lib/courses'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { Avatar } from '../../components/Avatar'
import { Header } from '../../components/Header'
import { IconBolt, IconCheck, IconClose, IconCourier, IconMic, IconPhone, IconPlace } from '../../components/icons'
import { Link } from 'react-router'
import { listItem, spring } from '../../motion/variants'
import './admin.css'
import { RoleCard } from '../../components/RoleBadge'

export function AdminHome() {
  const { profile } = useSession()
  const { value: pending, ready } = usePendingCouriers(profile?.role === 'admin')
  const [busy, setBusy] = useState<string | null>(null)

  const decide = async (uid: string, status: 'active' | 'refused') => {
    setBusy(uid)
    try {
      await setCourierStatus({ uid, status })
      void playSound(status === 'active' ? 'success' : 'tap')
    } catch (e) {
      console.error('[admin] coursier', e)
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Header />
      <main className="screen">
        <RoleCard />
        <div className="step-head">
          <IconCourier size={34} className="gold-text" />
          <h1 className="title">Coursiers</h1>
          <AudioHint segments={[p('valider')]} auto={false} />
        </div>
        <div className="admin-tabs">
          <Link to="/admin/voix" className="btn">
            <IconMic size={24} className="gold-text" /> Voix
          </Link>
          <Link to="/admin/stats" className="btn">
            <IconBolt size={24} className="gold-text" /> Pilote
          </Link>
          <Link to="/admin/catalogue" className="btn">
            <IconPhone size={24} className="gold-text" /> Catalogue
          </Link>
        </div>
        {!ready ? (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        ) : pending.length === 0 ? (
          <div className="card empty-state">
            <IconCheck size={44} className="ok-text" />
          </div>
        ) : (
          <ul className="admin-list">
            <AnimatePresence initial={false}>
              {pending.map((c) => (
                <motion.li key={c.uid} layout variants={listItem} initial="initial" animate="animate" exit="exit">
                  <div className="card admin-courier">
                    <Avatar url={c.photoUrl} large />
                    <div className="request-info">
                      <b>{c.name}</b>
                      <span className="label">{c.phone}</span>
                      <span className="label">
                        <IconPlace size={16} /> {c.place} · parrain {c.courier?.sponsorPhone}
                      </span>
                    </div>
                    <div className="admin-actions">
                      <motion.button
                        type="button"
                        className="btn btn-icon admin-ok"
                        aria-label="Valider"
                        whileTap={{ scale: 0.9 }}
                        transition={spring}
                        disabled={busy === c.uid}
                        onClick={() => decide(c.uid, 'active')}
                      >
                        <IconCheck size={28} />
                      </motion.button>
                      <motion.button
                        type="button"
                        className="btn btn-icon admin-no"
                        aria-label="Refuser"
                        whileTap={{ scale: 0.9 }}
                        transition={spring}
                        disabled={busy === c.uid}
                        onClick={() => decide(c.uid, 'refused')}
                      >
                        <IconClose size={26} />
                      </motion.button>
                    </div>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </main>
    </>
  )
}
