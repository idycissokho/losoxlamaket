// Coursiers : à valider, puis le classement (livraisons, gains, note, présence, course en cours).
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { setCourierStatus } from '../../lib/courses'
import { playSound } from '../../lib/sounds'
import { Avatar } from '../../components/Avatar'
import { IconCheck, IconClose } from '../../components/icons'
import { Loading, PageHead, useDash } from './Dashboard'
import { ago, isOnline, money, msOf, type Person } from './data'

export function Couriers() {
  const { users, courses, ready, now } = useDash()
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const couriers = users.filter((u) => u.role === 'courier')
  const pending = couriers.filter((u) => u.courier?.status === 'pending')
  const stats = useMemo(() => {
    const m = new Map<string, { n: number; earned: number; holding: number; today: number }>()
    const today = new Date(now).setHours(0, 0, 0, 0)
    for (const c of courses) {
      if (!c.courierUid || c.mode === 'seller') continue
      const s = m.get(c.courierUid) ?? { n: 0, earned: 0, holding: 0, today: 0 }
      const d = msOf(c.deliveredAt)
      if (d) {
        s.n++
        s.earned += c.fee ?? 0
        if (d >= today) s.today++
      }
      if (c.paymentStatus === 'collected') s.holding += c.amountToCollect ?? 0
      m.set(c.courierUid, s)
    }
    return m
  }, [courses, now])
  const others = couriers
    .filter((u) => u.courier?.status !== 'pending')
    .sort((a, b) => (stats.get(b.id)?.n ?? 0) - (stats.get(a.id)?.n ?? 0))

  const decide = async (u: Person, status: 'active' | 'refused' | 'suspended') => {
    setBusy(u.id)
    setErr(null)
    try {
      await setCourierStatus({ uid: u.id, status })
      void playSound(status === 'active' ? 'success' : 'tap')
    } catch (e) {
      console.error('[dashboard] coursier', e)
      setErr(`${u.name} : action refusée`)
    } finally {
      setBusy(null)
    }
  }

  if (!ready) return <Loading />
  return (
    <>
      <PageHead
        title="Coursiers"
        sub={`${others.filter((u) => u.courier?.status === 'active').length} actifs · ${others.filter((u) => isOnline(u, now) && u.courier?.status === 'active').length} en ligne · ${pending.length} à valider`}
      />
      {err && <p className="db-error">{err}</p>}
      {pending.length > 0 && (
        <section className="db-card">
          <h2>À valider</h2>
          <ul className="db-pending">
            {pending.map((u) => (
              <li key={u.id}>
                <Avatar url={u.photoUrl} large />
                <span>
                  <b>{u.name}</b>
                  <small>
                    {u.phone} · place {u.place} · parrain {u.courier?.sponsorPhone || '—'}
                  </small>
                </span>
                <button type="button" className="db-btn is-ok" disabled={busy === u.id} onClick={() => decide(u, 'active')}>
                  <IconCheck size={18} /> Valider
                </button>
                <button type="button" className="db-btn is-no" disabled={busy === u.id} onClick={() => decide(u, 'refused')}>
                  <IconClose size={18} /> Refuser
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="db-card db-table-wrap">
        <table className="db-table">
          <thead>
            <tr>
              <th>Coursier</th>
              <th>Statut</th>
              <th>Présence</th>
              <th className="num">Aujourd’hui</th>
              <th className="num">Livraisons 30 j</th>
              <th className="num">Gagné 30 j</th>
              <th className="num">Argent en main</th>
              <th className="num">Note</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {others.map((u) => {
              const s = stats.get(u.id)
              const on = isOnline(u, now)
              const st = u.courier?.status
              return (
                <tr key={u.id}>
                  <td>
                    <Link to={`/admin/utilisateurs?id=${u.id}`} className="db-person">
                      <Avatar url={u.photoUrl} />
                      <span>
                        <b>{u.name}</b>
                        <small>place {u.place}</small>
                      </span>
                    </Link>
                  </td>
                  <td>
                    <span className={`db-pill tone-${st === 'active' ? 'ok' : 'no'}`}>
                      {st === 'active' ? <IconCheck size={14} /> : <IconClose size={14} />}
                      {{ active: 'Actif', suspended: 'Suspendu', refused: 'Refusé', pending: 'En attente' }[st ?? 'pending']}
                    </span>
                  </td>
                  <td className="nowrap">
                    <span className={`db-presence${on ? ' is-on' : ''}`}>{on ? 'en ligne' : ago(msOf(u.lastSeen), now)}</span>
                    {u.courier?.currentCourseId && <small className="db-place"> · en course</small>}
                  </td>
                  <td className="num">{s?.today ?? 0}</td>
                  <td className="num">{s?.n ?? 0}</td>
                  <td className="num">{money(s?.earned)}</td>
                  <td className={`num${s?.holding ? ' wait-text' : ''}`}>{s?.holding ? money(s.holding) : '—'}</td>
                  <td className="num">{u.courier?.rating ? `${u.courier.rating.toFixed(1)} ★` : '—'}</td>
                  <td>
                    {st === 'active' ? (
                      <button type="button" className="db-btn is-small" disabled={busy === u.id} onClick={() => decide(u, 'suspended')}>
                        Suspendre
                      </button>
                    ) : (
                      <button type="button" className="db-btn is-small is-ok" disabled={busy === u.id} onClick={() => decide(u, 'active')}>
                        Activer
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </>
  )
}
