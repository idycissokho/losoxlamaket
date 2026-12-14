// En direct : le journal de toutes les actions, en phrases, de la plus récente à la plus ancienne.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import type { PartRequest } from '../../lib/requests'
import { PageHead, useDash } from './Dashboard'
import { ago, clock, downloadCsv, msOf, ROLE_LABEL, type DashEvent } from './data'
import { eventText } from './eventText'
import { RoleTag } from './Status'

const ROLES = ['all', 'repairer', 'seller', 'courier', 'system'] as const

export function FeedList({ events, requestsById, now }: { events: DashEvent[]; requestsById: Map<string, PartRequest>; now: number }) {
  if (!events.length) return <p className="db-empty">Aucune action pour l’instant</p>
  return (
    <ol className="db-feed">
      <AnimatePresence initial={false}>
        {events.map((e) => {
          const req = e.requestId ? requestsById.get(e.requestId) : undefined
          const { text, tone } = eventText(e, req)
          const at = msOf(e.at)
          const who = e.actor.role === 'system' ? 'Système' : e.actor.role === 'visitor' ? 'Visiteur' : (e.actor.name ?? 'Nouveau compte')
          return (
            <motion.li
              key={e.id}
              layout="position"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className={`tone-${tone}`}
            >
              <time title={at ? new Date(at).toLocaleString('fr-FR') : ''}>
                {clock(at)}
                <small>{ago(at, now)}</small>
              </time>
              <span className="db-feed-mark" aria-hidden />
              <span className="db-feed-body">
                {e.actor.uid ? (
                  <Link to={`/admin/utilisateurs?id=${e.actor.uid}`} className="db-who">
                    {who}
                  </Link>
                ) : (
                  <b className="db-who">{who}</b>
                )}
                {e.actor.role && <RoleTag role={e.actor.role} />}
                {e.actor.place && <small className="db-place">place {e.actor.place}</small>}
                <span className="db-feed-text">{text}</span>
              </span>
              {e.requestId && (
                <Link to={`/admin/transactions?id=${e.requestId}`} className="db-more">
                  Voir
                </Link>
              )}
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ol>
  )
}

export function Live() {
  const { events, requestsById, now } = useDash()
  const [role, setRole] = useState<(typeof ROLES)[number]>('all')
  const [problems, setProblems] = useState(false)
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return events.filter((e) => {
      if (role !== 'all' && e.actor.role !== role) return false
      if (problems && eventText(e, undefined).tone !== 'no') return false
      if (!s) return true
      const req = e.requestId ? requestsById.get(e.requestId) : undefined
      return `${e.actor.name ?? ''} ${e.actor.place ?? ''} ${eventText(e, req).text}`.toLowerCase().includes(s)
    })
  }, [events, role, problems, q, requestsById])

  const exportCsv = () =>
    downloadCsv(
      'journal',
      ['Heure', 'Qui', 'Rôle', 'Place', 'Action', 'Demande', 'Course', 'OK'],
      list.map((e) => {
        const at = msOf(e.at)
        return [
          at ? new Date(at).toLocaleString('fr-FR') : '',
          e.actor.name,
          ROLE_LABEL[e.actor.role ?? ''] ?? e.actor.role,
          e.actor.place,
          eventText(e, e.requestId ? requestsById.get(e.requestId) : undefined).text,
          e.requestId,
          e.courseId,
          e.ok ? 'oui' : 'non',
        ]
      }),
    )

  return (
    <>
      <PageHead title="En direct" sub="Chaque action, qui l’a faite et à quelle heure (400 dernières)">
        <button type="button" className="db-btn" onClick={exportCsv}>
          Exporter CSV
        </button>
      </PageHead>
      <div className="db-filters">
        <div className="db-seg">
          {ROLES.map((r) => (
            <button key={r} type="button" className={role === r ? 'is-on' : ''} onClick={() => setRole(r)}>
              {r === 'all' ? 'Tous' : ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        <label className="db-check">
          <input type="checkbox" checked={problems} onChange={(e) => setProblems(e.target.checked)} /> Problèmes seulement
        </label>
        <input
          className="db-search"
          placeholder="Chercher un nom, une place, une pièce…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <section className="db-card">
        <FeedList events={list} requestsById={requestsById} now={now} />
      </section>
    </>
  )
}
