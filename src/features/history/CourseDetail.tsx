// Détail d'une vente / course : quoi, qui, combien, et chaque étape avec son heure (traçabilité).
// Lisible par le boutiquier, le réparateur et le coursier de cette course (règles Firestore).
import { useParams } from 'react-router'
import { useCourse } from '../../lib/courses'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { CourseStatusPill, CourseTimeline } from '../../components/CourseTimeline'
import { fmtTime } from '../../lib/courseSteps'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { IconCheck, IconCourier, IconHourglass, IconPlace, IconRepairer, IconSeller } from '../../components/icons'
import './history.css'

export function CourseDetail() {
  const { id } = useParams()
  const { value: c, ready } = useCourse(id)
  const money = (n: number | null | undefined) => (n ?? 0).toLocaleString('fr-FR')

  if (!ready || !c) {
    return (
      <>
        <Header back="/historique" />
        <main className="screen screen-center">
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        </main>
      </>
    )
  }
  const bySeller = c.mode === 'seller'
  const paid = c.paymentStatus === 'handed_to_seller'
  return (
    <>
      <Header back="/historique" />
      <main className="screen course-detail">
        <div className="card detail-head">
          <span className="request-part">
            <PartIcon part={c.partId} size={44} />
          </span>
          <div className="history-info">
            <b className="detail-model">{c.modelName}</b>
            <span className="label">
              {PART_LABELS[c.partId] ?? c.partId}
              {c.quality && ` · ${c.quality === 'original' ? '★ Original' : '☆ Copie'}`}
            </span>
            <span className="history-date">{fmtTime(c.createdAt)}</span>
          </div>
          <CourseStatusPill status={c.status} />
        </div>

        <div className="card detail-people">
          <div className="person">
            <IconSeller size={26} className="ok-text" />
            <b>{c.sellerName}</b>
            <span className="place-chip">
              <IconPlace size={18} /> {c.pickupPlace}
            </span>
          </div>
          <div className="person">
            {bySeller ? <IconSeller size={26} className="ok-text" /> : <IconCourier size={26} style={{ color: 'var(--wait)' }} />}
            <b>{bySeller ? 'Je livre' : (c.courierName ?? '—')}</b>
          </div>
          <div className="person">
            <IconRepairer size={26} className="move-text" />
            <b>{c.repairerName}</b>
            <span className="place-chip">
              <IconPlace size={18} /> {c.dropoffPlace}
            </span>
          </div>
        </div>

        <div className="card detail-money">
          <div className="money-row">
            <PartIcon part={c.partId} size={22} /> <span>{money(c.piecePrice)} F</span>
          </div>
          <div className="money-row">
            <IconCourier size={22} /> <span>{money(c.fee)} F</span>
          </div>
          <div className="money-row is-total">
            <span>=</span> <b>{money(c.amountToCollect)} F</b>
          </div>
          <div className={`money-paid ${paid ? 'is-ok' : 'is-wait'}`}>
            {paid ? <IconCheck size={22} /> : <IconHourglass size={22} />}
            {paid ? 'Payée' : c.paymentStatus === 'collected' ? 'Encaissée' : 'À payer'}
          </div>
        </div>

        <section className="card">
          <div className="section-head">
            <h2>Suivi</h2>
            <AudioHint segments={[p('suivi')]} auto={false} />
          </div>
          <CourseTimeline course={c} />
        </section>
      </main>
    </>
  )
}
