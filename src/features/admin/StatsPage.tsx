// Indicateurs du pilote (CLAUDE.md §12) : demandes/jour, délais, taux sans offre, coursiers,
// historique des courses et encaissements (§11), réglages frais et plafond.
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { callable } from '../../lib/api'
import { db } from '../../lib/firebase'
import { playSound } from '../../lib/sounds'
import { Header } from '../../components/Header'
import { NumPad } from '../../components/NumPad'
import { IconBolt, IconCheck, IconCourier, IconHourglass } from '../../components/icons'
import './admin.css'

interface Stats {
  days: { day: string; requests: number }[]
  totalRequests: number
  requestToOffer: { median: number | null; mean: number | null }
  acceptToDelivery: { median: number | null; mean: number | null }
  noOfferRate: number | null
  couriers: { uid: string; name: string; deliveries: number; earned: number }[]
  recentCourses: {
    id: string
    status: string
    paymentStatus: string
    courierName: string | null
    sellerName: string
    amountToCollect: number
  }[]
}

const pilotStats = callable<{ days: number }, Stats>('pilotStats')
const RANGES = [7, 14, 30]
const PAYMENT: Record<string, { label: string; color: string }> = {
  pending: { label: '⏳ À encaisser', color: 'var(--wait)' },
  collected: { label: '🏃 Chez coursier', color: 'var(--move)' },
  handed_to_seller: { label: '✓ Remis', color: 'var(--ok)' },
}
const dec = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const fmtMin = (v: number | null) => (v == null ? '—' : v < 60 ? `${dec.format(v)} min` : `${dec.format(v / 60)} h`)

export function StatsPage() {
  const [days, setDays] = useState(14)
  const [state, setState] = useState<{ days: number; stats: Stats | null; error: boolean }>({ days: 0, stats: null, error: false })
  useEffect(() => {
    let live = true
    pilotStats({ days })
      .then((r) => live && setState({ days, stats: r, error: false }))
      .catch((e) => {
        console.error('[stats]', e)
        if (live) setState({ days, stats: null, error: true })
      })
    return () => {
      live = false
    }
  }, [days])
  const s = state.days === days ? state.stats : null

  return (
    <>
      <Header back="/admin" />
      <main className="screen">
        <div className="step-head">
          <IconBolt size={32} className="gold-text" />
          <h1 className="title">Pilote</h1>
        </div>
        {/* Filtre de période : une seule rangée, au-dessus des graphiques */}
        <div className="range-filter" role="tablist" aria-label="Période">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={days === r}
              className={`btn${days === r ? ' btn-primary' : ''}`}
              onClick={() => setDays(r)}
            >
              {r} j
            </button>
          ))}
        </div>

        {!s ? (
          state.error && state.days === days ? (
            <p className="label">Erreur</p>
          ) : (
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
          )
        ) : (
          <>
            <div className="kpi-grid">
              <Kpi label="Demandes" value={String(s.totalRequests)} />
              <Kpi label="Demande → offre" value={fmtMin(s.requestToOffer.median)} hint={`moy. ${fmtMin(s.requestToOffer.mean)}`} />
              <Kpi label="Acceptée → livrée" value={fmtMin(s.acceptToDelivery.median)} hint={`moy. ${fmtMin(s.acceptToDelivery.mean)}`} />
              <Kpi label="Sans offre" value={s.noOfferRate == null ? '—' : `${s.noOfferRate} %`} />
            </div>
            <RequestsChart days={s.days} />
            <section className="card">
              <h2 className="section-title">
                <IconCourier size={22} className="gold-text" /> Coursiers
              </h2>
              {s.couriers.length ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Courses</th>
                      <th>Gagné</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.couriers.map((c) => (
                      <tr key={c.uid}>
                        <td>{c.name}</td>
                        <td className="num">{c.deliveries}</td>
                        <td className="num">{c.earned.toLocaleString('fr-FR')} F</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="label">—</p>
              )}
            </section>
            <section className="card">
              <h2 className="section-title">
                <IconHourglass size={22} className="gold-text" /> Courses récentes
              </h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Boutique</th>
                    <th>Coursier</th>
                    <th>Montant</th>
                    <th>Argent</th>
                  </tr>
                </thead>
                <tbody>
                  {s.recentCourses.map((c) => (
                    <tr key={c.id}>
                      <td>{c.sellerName}</td>
                      <td>{c.courierName ?? '—'}</td>
                      <td className="num">{c.amountToCollect.toLocaleString('fr-FR')} F</td>
                      <td style={{ color: PAYMENT[c.paymentStatus]?.color }}>{PAYMENT[c.paymentStatus]?.label ?? c.paymentStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
        <ConfigCard />
      </main>
    </>
  )
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card kpi">
      <span className="label">{label}</span>
      <span className="kpi-value">{value}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </div>
  )
}

/** Demandes par jour : une série → pas de légende ; barres fines, tableau accessible, info au toucher. */
function RequestsChart({ days }: { days: Stats['days'] }) {
  const max = Math.max(1, ...days.map((d) => d.requests))
  const [active, setActive] = useState<number | null>(null)
  const shown = active ?? days.length - 1
  return (
    <section className="card chart-card" aria-label="Demandes par jour">
      <div className="chart-head">
        <h2 className="section-title">Demandes / jour</h2>
        <span className="chart-readout" aria-live="polite">
          {new Date(days[shown].day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · <b>{days[shown].requests}</b>
        </span>
      </div>
      <div className="chart" role="img" aria-hidden="true" onPointerLeave={() => setActive(null)}>
        <span className="chart-max">{max}</span>
        <div className="chart-bars">
          {days.map((d, i) => (
            <div
              key={d.day}
              className={`chart-col${active === i ? ' is-active' : ''}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => setActive(i)}
            >
              <motion.span
                className="chart-bar"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: d.requests / max }}
                transition={{ duration: 0.35, delay: i * 0.02, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>Demandes par jour</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.day}</th>
              <td>{d.requests}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** Frais de course et plafond des nouveaux coursiers (questions ouvertes §16 → paramètres admin). */
function ConfigCard() {
  const [fee, setFee] = useState('')
  const [cap, setCap] = useState('')
  const [editing, setEditing] = useState<'fee' | 'cap'>('fee')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    void getDoc(doc(db, 'config', 'app')).then((snap) => {
      setFee(String(snap.get('courseFee') ?? 200))
      setCap(String(snap.get('newCourierCap') ?? 50000))
    })
  }, [])
  const save = async () => {
    await setDoc(
      doc(db, 'config', 'app'),
      { courseFee: Number(fee) || 0, newCourierCap: Number(cap) || 0, updatedAt: serverTimestamp() },
      { merge: true },
    )
    setSaved(true)
    void playSound('success')
  }
  return (
    <section className="card config-card">
      <h2 className="section-title">Réglages</h2>
      <div className="config-fields">
        <button type="button" className={`config-field${editing === 'fee' ? ' is-active' : ''}`} onClick={() => setEditing('fee')}>
          <span className="label">Frais course</span>
          <b>{Number(fee || 0).toLocaleString('fr-FR')} F</b>
        </button>
        <button type="button" className={`config-field${editing === 'cap' ? ' is-active' : ''}`} onClick={() => setEditing('cap')}>
          <span className="label">Plafond nouveau</span>
          <b>{Number(cap || 0).toLocaleString('fr-FR')} F</b>
        </button>
      </div>
      <NumPad
        value={editing === 'fee' ? fee : cap}
        onChange={(v) => {
          setSaved(false)
          ;(editing === 'fee' ? setFee : setCap)(v.replace(/^0+(?=\d)/, ''))
        }}
        maxLength={editing === 'fee' ? 5 : 7}
        onSubmit={save}
        canSubmit={!saved}
      />
      {saved && <IconCheck size={28} className="ok-text" />}
    </section>
  )
}
