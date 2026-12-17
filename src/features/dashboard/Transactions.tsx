// Transactions : chaque demande avec sa vente et sa course, filtres, et le détail complet (offres,
// étapes avec l'heure, journal des actions) dans un panneau.
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { partLabel } from '../../lib/parts'
import { useOffers } from '../../lib/offers'
import { PartIcon } from '../../components/PartIcon'
import { IconClose } from '../../components/icons'
import { Loading, PageHead, useDash } from './Dashboard'
import { dateTime, downloadCsv, duration, money, msOf, startOfDay, useEventsFor } from './data'
import { FeedList } from './Live'
import { Stage } from './Status'
import { buildTx, type Tx } from './tx'

const FILTERS = [
  { key: 'all', label: 'Toutes' },
  { key: 'live', label: 'En cours' },
  { key: 'stuck', label: 'Bloquées' },
  { key: 'done', label: 'Payées' },
  { key: 'lost', label: 'Sans suite' },
] as const
const PERIODS = [
  { key: 1, label: "Aujourd'hui" },
  { key: 7, label: '7 j' },
  { key: 30, label: '30 j' },
] as const

export function Transactions() {
  const { requests, coursesByRequest, ready, now } = useDash()
  const [params, setParams] = useSearchParams()
  const f = (params.get('f') ?? 'all') as (typeof FILTERS)[number]['key']
  const openId = params.get('id')
  const [days, setDays] = useState<number>(7)
  const [q, setQ] = useState('')
  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params)
    if (v === null) p.delete(k)
    else p.set(k, v)
    setParams(p, { replace: k !== 'id' })
  }

  const all = useMemo(() => buildTx(requests, coursesByRequest, now), [requests, coursesByRequest, now])
  const list = useMemo(() => {
    const from = days === 1 ? startOfDay(now) : now - days * 86_400_000
    const s = q.trim().toLowerCase()
    return all.filter((x) => {
      if (f !== 'stuck' && x.at < from) return false
      if (f === 'live' && (x.done || x.stuck)) return false
      if (f === 'stuck' && !x.stuck) return false
      if (f === 'done' && x.course?.paymentStatus !== 'handed_to_seller') return false
      if (f === 'lost' && !['annulee', 'expiree'].includes(x.req.status)) return false
      if (!s) return true
      const c = x.course
      return [
        x.req.repairerName,
        x.req.repairerPlace,
        x.req.modelName,
        partLabel(x.req.partId, x.req.partName),
        c?.sellerName,
        c?.pickupPlace,
        c?.courierName,
        x.id,
      ]
        .join(' ')
        .toLowerCase()
        .includes(s)
    })
  }, [all, f, days, q, now])
  const total = list.reduce((s, x) => s + (x.course?.deliveredAt ? x.amount : 0), 0)
  const open = openId ? all.find((x) => x.id === openId) : undefined

  const exportCsv = () =>
    downloadCsv(
      'transactions',
      [
        'Demandée',
        'Réparateur',
        'Place',
        'Pièce',
        'Modèle',
        'Boutiquier',
        'Place boutique',
        'Qui livre',
        'Coursier',
        'Prix pièce',
        'Frais',
        'Total',
        'Étape',
        'Livrée',
        'Payée',
      ],
      list.map((x) => {
        const c = x.course
        return [
          dateTime(x.at),
          x.req.repairerName,
          x.req.repairerPlace,
          partLabel(x.req.partId, x.req.partName),
          x.req.modelName,
          c?.sellerName,
          c?.pickupPlace,
          c ? (c.mode === 'seller' ? 'boutiquier' : c.mode === 'courier' ? 'coursier' : '') : '',
          c?.courierName,
          c?.piecePrice,
          c?.mode === 'seller' ? 0 : c?.fee,
          c?.amountToCollect,
          x.stage.label,
          dateTime(msOf(c?.deliveredAt)),
          dateTime(msOf(c?.paidAt)),
        ]
      }),
    )

  if (!ready) return <Loading />
  return (
    <>
      <PageHead title="Transactions" sub={`${list.length} demandes · ${money(total)} livrés`}>
        <button type="button" className="db-btn" onClick={exportCsv}>
          Exporter CSV
        </button>
      </PageHead>
      <div className="db-filters">
        <div className="db-seg">
          {FILTERS.map((x) => (
            <button
              key={x.key}
              type="button"
              className={f === x.key ? 'is-on' : ''}
              onClick={() => set('f', x.key === 'all' ? null : x.key)}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="db-seg">
          {PERIODS.map((x) => (
            <button key={x.key} type="button" className={days === x.key ? 'is-on' : ''} onClick={() => setDays(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
        <input className="db-search" placeholder="Nom, place, modèle, pièce…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <section className="db-card db-table-wrap">
        {list.length === 0 ? (
          <p className="db-empty">Rien ici</p>
        ) : (
          <table className="db-table">
            <thead>
              <tr>
                <th>Heure</th>
                <th>Pièce</th>
                <th>Réparateur</th>
                <th>Boutiquier</th>
                <th>Livreur</th>
                <th className="num">Total</th>
                <th>Étape</th>
                <th className="num">Durée</th>
              </tr>
            </thead>
            <tbody>
              {list.map((x) => {
                const c = x.course
                const end = msOf(c?.deliveredAt)
                return (
                  <tr
                    key={x.id}
                    onClick={() => set('id', x.id)}
                    className={`${x.stuck ? 'is-stuck' : ''}${openId === x.id ? ' is-open' : ''}`}
                  >
                    <td className="nowrap">{dateTime(x.at)}</td>
                    <td>
                      <span className="db-part">
                        <PartIcon part={x.req.partId} size={22} />
                        <span>
                          <b>{partLabel(x.req.partId, x.req.partName)}</b>
                          <small>
                            {x.req.modelName}
                            {x.req.audience === 'repairers' && <span className="db-peer"> · 🔧 → 🔧 entre réparateurs</span>}
                          </small>
                        </span>
                      </span>
                    </td>
                    <td>
                      {x.req.repairerName}
                      <small className="db-place"> · {x.req.repairerPlace}</small>
                    </td>
                    <td>
                      {c ? (
                        <>
                          {c.sellerName}
                          <small className="db-place"> · {c.pickupPlace}</small>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{c ? (c.mode === 'seller' ? 'Boutiquier' : (c.courierName ?? (c.mode === 'courier' ? 'cherche…' : '—'))) : '—'}</td>
                    <td className="num">{x.amount ? money(x.amount) : '—'}</td>
                    <td>
                      <Stage stage={x.stage} />
                      {x.stuck && <small className="db-stuck-why">{x.stuck}</small>}
                    </td>
                    <td className="num nowrap">{end ? duration(end - x.at) : duration(x.done ? null : now - x.at)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
      <AnimatePresence>{open && <TxDrawer key={open.id} tx={open} onClose={() => set('id', null)} />}</AnimatePresence>
    </>
  )
}

export function Drawer({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return (
    <>
      <motion.div
        className="db-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <motion.aside
        className="db-drawer"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        role="dialog"
        aria-modal="true"
      >
        <header>
          <h2>{title}</h2>
          <button type="button" className="db-icon-btn" aria-label="Fermer" onClick={onClose}>
            <IconClose size={20} />
          </button>
        </header>
        <div className="db-drawer-body">{children}</div>
      </motion.aside>
    </>
  )
}

function TxDrawer({ tx, onClose }: { tx: Tx; onClose: () => void }) {
  const { requestsById, now } = useDash()
  const offers = useOffers(tx.id)
  const events = useEventsFor('requestId', tx.id)
  const { req, course: c } = tx
  const firstOffer = msOf((req as typeof req & { firstOfferAt?: { toMillis: () => number } }).firstOfferAt)
  const steps: [string, number | null][] = [
    ['Demandée', msOf(req.createdAt)],
    ['1er prix reçu', firstOffer],
    ['Prix accepté', msOf(c?.createdAt)],
    ['Coursier appelé', msOf(c?.openedAt)],
    [c?.mode === 'seller' ? 'Boutiquier part' : 'Course prise', msOf(c?.takenAt)],
    ['Pièce récupérée', msOf(c?.pickedUpAt)],
    ['Livrée (code bon)', msOf(c?.deliveredAt)],
    ['Argent remis', msOf(c?.paidAt)],
  ]
  const start = msOf(req.createdAt) ?? 0
  return (
    <Drawer
      onClose={onClose}
      title={
        <span className="db-part">
          <PartIcon part={req.partId} size={28} />
          <span>
            <b>
              {partLabel(req.partId, req.partName)} · {req.modelName}
            </b>
            <small>
              n° {tx.id.slice(0, 8)}
              {req.audience === 'repairers' && ' · 🔧 → 🔧 entre réparateurs'}
            </small>
          </span>
        </span>
      }
    >
      <div className="db-row-between">
        <Stage stage={tx.stage} />
        {tx.stuck && <em className="no-text">{tx.stuck}</em>}
      </div>

      <dl className="db-facts">
        <dt>Réparateur</dt>
        <dd>
          <Link to={`/admin/utilisateurs?id=${req.repairerUid}`}>{req.repairerName}</Link> · place {req.repairerPlace}
        </dd>
        <dt>Qualité voulue</dt>
        <dd>{req.quality === 'any' || !req.quality ? 'peu importe' : req.quality}</dd>
        {c && (
          <>
            <dt>Boutiquier</dt>
            <dd>
              <Link to={`/admin/utilisateurs?id=${c.sellerUid}`}>{c.sellerName}</Link> · place {c.pickupPlace}
            </dd>
            <dt>Livreur</dt>
            <dd>
              {c.mode === 'seller' ? (
                'le boutiquier lui-même'
              ) : c.courierUid ? (
                <Link to={`/admin/utilisateurs?id=${c.courierUid}`}>{c.courierName ?? 'coursier'}</Link>
              ) : (
                '—'
              )}
            </dd>
            <dt>Pièce + course</dt>
            <dd>
              {money(c.piecePrice)} + {money(c.mode === 'seller' ? 0 : c.fee)} = <b>{money(c.amountToCollect)}</b>
            </dd>
            <dt>Argent</dt>
            <dd>{{ pending: 'à encaisser', collected: 'chez le livreur', handed_to_seller: 'remis au boutiquier' }[c.paymentStatus]}</dd>
          </>
        )}
      </dl>

      {(req.photoUrl || req.voiceNoteUrl) && (
        <div className="db-media">
          {req.photoUrl && <img src={req.photoUrl} alt="Photo envoyée" />}
          {req.voiceNoteUrl && <audio controls src={req.voiceNoteUrl} />}
        </div>
      )}

      <h3>Offres ({offers.length})</h3>
      {offers.length === 0 ? (
        <p className="db-empty">Aucune</p>
      ) : (
        <ul className="db-offers">
          {offers.map((o) => (
            <li key={o.id} className={o.id === req.acceptedOfferId || o.sellerUid === req.acceptedSellerUid ? 'is-won' : ''}>
              <span>
                <b>{o.sellerName}</b> · place {o.sellerPlace}
              </span>
              <span>
                {o.available
                  ? `${money(o.price)} · ${o.quality ?? ''} · ${o.delivery === 'seller' ? 'je livre' : o.delivery === 'courier' ? 'coursier' : ''}`
                  : 'pas en stock'}
              </span>
              <small>{o.createdAt ? `+${duration((msOf(o.createdAt) ?? 0) - start)}` : ''}</small>
            </li>
          ))}
        </ul>
      )}

      <h3>Étapes</h3>
      <ol className="db-steps">
        {steps.map(([label, t]) => (
          <li key={label} className={t ? 'is-done' : ''}>
            <span>{label}</span>
            <time>{t ? `${dateTime(t)} · +${duration(t - start)}` : '—'}</time>
          </li>
        ))}
      </ol>

      <h3>Journal</h3>
      <FeedList events={events.rows} requestsById={requestsById} now={now} />
    </Drawer>
  )
}
