// Utilisateurs : tout le monde, en ligne ou pas, ce qu'il a fait sur 30 jours ; le détail d'une
// personne montre son profil, ses transactions et chacune de ses actions avec l'heure.
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence } from 'motion/react'
import { PART_LABELS } from '../../lib/parts'
import { Avatar } from '../../components/Avatar'
import { Loading, PageHead, useDash } from './Dashboard'
import { ago, dateTime, downloadCsv, isOnline, money, msOf, ROLE_LABEL, useEventsFor, type Person } from './data'
import { FeedList } from './Live'
import { RoleTag, Stage } from './Status'
import { Drawer } from './Transactions'
import { buildTx } from './tx'
import { callable } from '../../lib/api'

const resetPinFn = callable<{ uid: string }, { ok: boolean }>('adminResetPin')

/** Code oublié : efface le code ; à la prochaine connexion, l'utilisateur en choisit un nouveau. */
function ResetPin({ uid }: { uid: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  if (state === 'done') return <span>Effacé : il en choisira un nouveau à la prochaine connexion</span>
  return (
    <button
      type="button"
      className="db-btn"
      disabled={state === 'busy'}
      onClick={async () => {
        if (!window.confirm('Effacer le code secret ? L’utilisateur en choisira un nouveau à sa prochaine connexion.')) return
        setState('busy')
        try {
          await resetPinFn({ uid })
          setState('done')
        } catch {
          setState('error')
        }
      }}
    >
      {state === 'error' ? 'Échec, réessayer' : 'Effacer le code (oublié)'}
    </button>
  )
}

const ROLES = ['all', 'repairer', 'seller', 'courier', 'admin'] as const

interface Activity {
  count: number
  money: number
  label: string
}

export function useActivity() {
  const { requests, courses } = useDash()
  return useMemo(() => {
    const m = new Map<string, Activity>()
    const add = (uid: string | null | undefined, label: string, amount = 0) => {
      if (!uid) return
      const a = m.get(uid) ?? { count: 0, money: 0, label }
      a.count++
      a.money += amount
      m.set(uid, a)
    }
    for (const r of requests) add(r.repairerUid, 'demandes', 0)
    for (const c of courses) {
      if (c.paymentStatus === 'handed_to_seller' || c.deliveredAt) {
        add(c.sellerUid, 'ventes', c.piecePrice ?? 0)
        if (c.mode !== 'seller') add(c.courierUid, 'livraisons', c.fee ?? 0)
      }
      const r = m.get(c.repairerUid)
      if (r && c.deliveredAt) r.money += c.amountToCollect ?? 0
    }
    return m
  }, [requests, courses])
}

export function Users() {
  const { users, ready, now } = useDash()
  const [params, setParams] = useSearchParams()
  const role = (params.get('role') ?? 'all') as (typeof ROLES)[number]
  const openId = params.get('id')
  const [q, setQ] = useState('')
  const activity = useActivity()
  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params)
    if (v === null) p.delete(k)
    else p.set(k, v)
    setParams(p, { replace: k !== 'id' })
  }
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return users
      .filter((u) => (role === 'all' || u.role === role) && (!s || `${u.name} ${u.phone} ${u.place}`.toLowerCase().includes(s)))
      .sort((a, b) => (msOf(b.lastSeen) ?? 0) - (msOf(a.lastSeen) ?? 0))
  }, [users, role, q])
  const open = openId ? users.find((u) => u.id === openId) : undefined
  const onlineCount = list.filter((u) => isOnline(u, now)).length

  const exportCsv = () =>
    downloadCsv(
      'utilisateurs',
      ['Nom', 'Rôle', 'Place', 'Téléphone', 'Marques', 'Statut coursier', 'Dernière activité', 'Activité 30 j', 'Montant 30 j'],
      list.map((u) => {
        const a = activity.get(u.id)
        return [
          u.name,
          ROLE_LABEL[u.role],
          u.place,
          u.phone,
          u.brands?.join(', '),
          u.courier?.status,
          dateTime(msOf(u.lastSeen)),
          a ? `${a.count} ${a.label}` : '',
          a?.money,
        ]
      }),
    )

  if (!ready) return <Loading />
  return (
    <>
      <PageHead title="Utilisateurs" sub={`${list.length} comptes · ${onlineCount} en ligne`}>
        <button type="button" className="db-btn" onClick={exportCsv}>
          Exporter CSV
        </button>
      </PageHead>
      <div className="db-filters">
        <div className="db-seg">
          {ROLES.map((r) => (
            <button key={r} type="button" className={role === r ? 'is-on' : ''} onClick={() => set('role', r === 'all' ? null : r)}>
              {r === 'all' ? 'Tous' : ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        <input className="db-search" placeholder="Nom, téléphone, place…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <section className="db-card db-table-wrap">
        <table className="db-table">
          <thead>
            <tr>
              <th>Nom</th>
              <th>Rôle</th>
              <th>Place</th>
              <th>Téléphone</th>
              <th>Vu</th>
              <th className="num">Activité 30 j</th>
              <th className="num">Montant 30 j</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => {
              const a = activity.get(u.id)
              const on = isOnline(u, now)
              return (
                <tr key={u.id} onClick={() => set('id', u.id)} className={openId === u.id ? 'is-open' : ''}>
                  <td>
                    <span className="db-person">
                      <Avatar url={u.photoUrl} />
                      <b>{u.name}</b>
                    </span>
                  </td>
                  <td>
                    <RoleTag role={u.role} />
                    {u.role === 'courier' && u.courier?.status !== 'active' && <small className="db-place"> · {u.courier?.status}</small>}
                  </td>
                  <td>{u.place}</td>
                  <td className="nowrap">{u.phone}</td>
                  <td className="nowrap">
                    <span className={`db-presence${on ? ' is-on' : ''}`}>{on ? 'en ligne' : ago(msOf(u.lastSeen), now)}</span>
                  </td>
                  <td className="num">{a ? `${a.count} ${a.label}` : '—'}</td>
                  <td className="num">{a?.money ? money(a.money) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
      <AnimatePresence>{open && <UserDrawer key={open.id} user={open} onClose={() => set('id', null)} />}</AnimatePresence>
    </>
  )
}

function UserDrawer({ user: u, onClose }: { user: Person; onClose: () => void }) {
  const { requests, coursesByRequest, requestsById, now } = useDash()
  const events = useEventsFor('actor.uid', u.id)
  const activity = useActivity().get(u.id)
  const tx = useMemo(
    () =>
      buildTx(requests, coursesByRequest, now).filter(
        (x) => x.req.repairerUid === u.id || x.course?.sellerUid === u.id || x.course?.courierUid === u.id,
      ),
    [requests, coursesByRequest, now, u.id],
  )
  const on = isOnline(u, now)
  return (
    <Drawer
      onClose={onClose}
      title={
        <span className="db-person">
          <Avatar url={u.photoUrl} large />
          <span>
            <b>{u.name}</b>
            <small>
              <RoleTag role={u.role} /> place {u.place}
            </small>
          </span>
        </span>
      }
    >
      <dl className="db-facts">
        <dt>Téléphone</dt>
        <dd>
          <a href={`tel:${u.phone}`}>{u.phone}</a>
        </dd>
        {u.role !== 'admin' && (
          <>
            <dt>Code secret</dt>
            <dd>
              <ResetPin uid={u.id} />
            </dd>
          </>
        )}
        <dt>Présence</dt>
        <dd>
          <span className={`db-presence${on ? ' is-on' : ''}`}>{on ? 'en ligne' : `hors ligne · vu ${ago(msOf(u.lastSeen), now)}`}</span>
          {u.online === false && ' (s’est mis hors ligne)'}
        </dd>
        {u.brands && u.brands.length > 0 && (
          <>
            <dt>Marques</dt>
            <dd>{u.brands.join(', ')}</dd>
          </>
        )}
        {u.courier && (
          <>
            <dt>Coursier</dt>
            <dd>
              {u.courier.status} · {u.courier.deliveries ?? 0} livraisons ·{' '}
              {u.courier.rating ? `${u.courier.rating.toFixed(1)} ★ (${u.courier.ratingCount ?? 0})` : 'pas noté'}
            </dd>
            <dt>Parrain</dt>
            <dd>{u.courier.sponsorPhone || '—'}</dd>
          </>
        )}
        <dt>30 derniers jours</dt>
        <dd>{activity ? `${activity.count} ${activity.label} · ${money(activity.money)}` : 'aucune activité'}</dd>
        <dt>Identifiant</dt>
        <dd className="db-mono">{u.id}</dd>
      </dl>

      <h3>Transactions ({tx.length})</h3>
      {tx.length === 0 ? (
        <p className="db-empty">Aucune</p>
      ) : (
        <ul className="db-mini-tx">
          {tx.slice(0, 15).map((x) => (
            <li key={x.id}>
              <Link to={`/admin/transactions?id=${x.id}`}>
                <span>
                  <b>
                    {PART_LABELS[x.req.partId] ?? x.req.partId} {x.req.modelName}
                  </b>
                  <small>{dateTime(x.at)}</small>
                </span>
                <span className="num">{x.amount ? money(x.amount) : ''}</span>
                <Stage stage={x.stage} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h3>Ses actions</h3>
      <FeedList events={events.rows} requestsById={requestsById} now={now} />
    </Drawer>
  )
}
