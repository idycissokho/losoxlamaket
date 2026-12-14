// Vue d'ensemble : chiffres du jour (comparés à hier), qui est en ligne, activité par heure et par jour,
// pièces et modèles les plus demandés, ce qui bloque.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PART_LABELS } from '../../lib/parts'
import { PartIcon } from '../../components/PartIcon'
import { Bars, Ranking } from './charts'
import { Loading, PageHead, useDash } from './Dashboard'
import { dayFigures, duration, isOnline, money, msOf, perDay, perHour, startOfDay, useCounts, type DayFigures } from './data'
import { buildTx } from './tx'
import { Stage } from './Status'
import { FeedList } from './Live'

type Kpi = { key: keyof DayFigures; label: string; fmt: (v: number | null) => string; lowerIsBetter?: boolean }
const KPIS: Kpi[] = [
  { key: 'requests', label: 'Demandes', fmt: (v) => String(v ?? 0) },
  { key: 'sales', label: 'Ventes conclues', fmt: (v) => String(v ?? 0) },
  { key: 'delivered', label: 'Livrées', fmt: (v) => String(v ?? 0) },
  { key: 'money', label: 'Argent circulé', fmt: (v) => money(v) },
  { key: 'courierEarnings', label: 'Gains coursiers', fmt: (v) => money(v) },
  { key: 'toFirstOffer', label: '1er prix en', fmt: (v) => duration(v), lowerIsBetter: true },
  { key: 'toDelivery', label: 'Livré en', fmt: (v) => duration(v), lowerIsBetter: true },
  { key: 'noOffer', label: 'Sans offre', fmt: (v) => String(v ?? 0), lowerIsBetter: true },
]

const CHARTS = [
  { key: 'requests', label: 'Demandes' },
  { key: 'delivered', label: 'Livraisons' },
  { key: 'money', label: 'Argent' },
] as const

export function Overview() {
  const { users, requests, courses, coursesByRequest, events, requestsById, ready, now } = useDash()
  const [chart, setChart] = useState<(typeof CHARTS)[number]['key']>('requests')
  const today = startOfDay(now)
  const t = useMemo(() => dayFigures(requests, courses, today), [requests, courses, today])
  const y = useMemo(() => dayFigures(requests, courses, today - 86_400_000), [requests, courses, today])
  const online = useMemo(() => {
    const by = { repairer: [0, 0], seller: [0, 0], courier: [0, 0] } as Record<string, [number, number]>
    for (const u of users) {
      if (!by[u.role]) continue
      if (u.role === 'courier' && u.courier?.status !== 'active') continue
      by[u.role][1]++
      if (isOnline(u, now)) by[u.role][0]++
    }
    return by
  }, [users, now])
  const tx = useMemo(() => buildTx(requests, coursesByRequest, now), [requests, coursesByRequest, now])
  const stuck = tx.filter((x) => x.stuck)
  const live =
    tx.filter((x) => !x.done && x.course).length +
    tx.filter((x) => !x.done && !x.course && !x.stuck && ['envoyee', 'offres_recues'].includes(x.req.status)).length
  const daily = useMemo(() => {
    if (chart === 'requests') return perDay(requests, (r) => msOf(r.createdAt), 14, now)
    if (chart === 'delivered') return perDay(courses, (c) => msOf(c.deliveredAt), 14, now)
    return perDay(
      courses,
      (c) => msOf(c.deliveredAt),
      14,
      now,
      (c) => c.amountToCollect ?? 0,
    )
  }, [chart, requests, courses, now])
  const hourly = useMemo(() => perHour(requests, today), [requests, today])
  const parts = useCounts(requests, (r) => r.partId)
  const models = useCounts(requests, (r) => r.modelName)
  const sellers = useCounts(courses, (c) => c.sellerName)

  if (!ready) return <Loading />
  return (
    <>
      <PageHead
        title="Vue d'ensemble"
        sub={new Date(now).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · en direct'}
      >
        <span className="db-live-dot">En direct</span>
      </PageHead>

      <section className="db-kpis">
        {KPIS.map((k) => {
          const a = t[k.key]
          const b = y[k.key]
          const diff = a !== null && b !== null ? a - b : null
          const better = diff === null || diff === 0 ? null : diff > 0 !== !!k.lowerIsBetter
          return (
            <div key={k.key} className="db-kpi">
              <span className="db-kpi-label">{k.label}</span>
              <b className="db-kpi-value">{k.fmt(a)}</b>
              <span className={`db-kpi-delta${better === null ? '' : better ? ' is-up' : ' is-down'}`}>
                {diff === null || diff === 0 ? 'comme hier' : `${diff > 0 ? '▲' : '▼'} hier : ${k.fmt(b)}`}
              </span>
            </div>
          )
        })}
      </section>

      <section className="db-grid-3">
        <div className="db-card db-online">
          <h2>En ligne maintenant</h2>
          {(
            [
              ['repairer', 'Réparateurs'],
              ['seller', 'Boutiquiers'],
              ['courier', 'Coursiers actifs'],
            ] as const
          ).map(([role, label]) => (
            <Link key={role} to={`/admin/utilisateurs?role=${role}`} className="db-online-row">
              <span className={`db-dot role-${role}`} />
              <span>{label}</span>
              <b className={online[role][0] === 0 ? 'no-text' : ''}>{online[role][0]}</b>
              <small>/ {online[role][1]}</small>
            </Link>
          ))}
        </div>
        <Link to="/admin/transactions?f=live" className="db-card db-big">
          <h2>En cours</h2>
          <b>{live}</b>
          <span>transactions qui avancent</span>
        </Link>
        <Link to="/admin/transactions?f=stuck" className={`db-card db-big${stuck.length ? ' is-alert' : ''}`}>
          <h2>Bloquées</h2>
          <b>{stuck.length}</b>
          <span>{stuck.length ? 'à regarder' : 'rien ne bloque'}</span>
        </Link>
      </section>

      {stuck.length > 0 && (
        <section className="db-card">
          <h2>À regarder</h2>
          <ul className="db-stuck">
            {stuck.slice(0, 6).map((x) => (
              <li key={x.id}>
                <Link to={`/admin/transactions?id=${x.id}`}>
                  <PartIcon part={x.req.partId} size={26} />
                  <span>
                    <b>
                      {PART_LABELS[x.req.partId] ?? x.req.partId} {x.req.modelName}
                    </b>
                    <small>
                      {x.req.repairerName} · {x.course?.sellerName ?? '—'}
                    </small>
                  </span>
                  <Stage stage={x.stage} />
                  <em>{x.stuck}</em>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="db-grid-2">
        <div className="db-card">
          <div className="db-card-head">
            <h2>14 derniers jours</h2>
            <div className="db-seg">
              {CHARTS.map((c) => (
                <button key={c.key} type="button" className={chart === c.key ? 'is-on' : ''} onClick={() => setChart(c.key)}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <Bars data={daily} label={`${chart} par jour`} format={chart === 'money' ? (v) => money(v) : undefined} />
        </div>
        <div className="db-card">
          <div className="db-card-head">
            <h2>Demandes par heure, aujourd'hui</h2>
          </div>
          <Bars data={hourly} label="Demandes par heure" />
        </div>
      </section>

      <section className="db-grid-3">
        <div className="db-card">
          <h2>Pièces demandées · 30 j</h2>
          <Ranking
            rows={parts.slice(0, 6).map(([k, v]) => ({ label: PART_LABELS[k] ?? k, value: v, icon: <PartIcon part={k} size={20} /> }))}
          />
        </div>
        <div className="db-card">
          <h2>Modèles · 30 j</h2>
          <Ranking rows={models.slice(0, 6).map(([k, v]) => ({ label: k, value: v }))} />
        </div>
        <div className="db-card">
          <h2>Boutiques qui vendent · 30 j</h2>
          <Ranking rows={sellers.slice(0, 6).map(([k, v]) => ({ label: k, value: v }))} />
        </div>
      </section>

      <section className="db-card">
        <div className="db-card-head">
          <h2>Dernières actions</h2>
          <Link to="/admin/direct" className="db-more">
            Tout voir →
          </Link>
        </div>
        <FeedList events={events.slice(0, 8)} requestsById={requestsById} now={now} />
      </section>
    </>
  )
}
