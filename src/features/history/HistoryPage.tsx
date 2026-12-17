// Historique (onglet du bas), le même pour les 3 rôles, comme les transactions Wave :
// groupé par jour (Aujourd'hui, Hier, date) avec le total du jour ; toucher une ligne → tout le détail.
import { motion } from 'motion/react'
import { useSession } from '../../app/session'
import { useMyCourses, type Course } from '../../lib/courses'
import { courseAmount, groupByDay } from '../../lib/courseSteps'
import { p } from '../../lib/phrases'
import { useMyRequests, type PartRequest } from '../../lib/requests'
import type { Role } from '../../lib/types'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { CourseRow, RequestRow } from '../../components/home/Rows'
import { IconHistory } from '../../components/icons'
import { cascade, listItem } from '../../motion/variants'
import './history.css'

export function HistoryPage() {
  const { profile } = useSession()
  if (!profile) return null
  return (
    <>
      <Header />
      <main className="screen">
        <div className="step-head">
          <IconHistory size={34} className="gold-text" />
          <h1 className="title">Historique</h1>
          <AudioHint segments={[p('historique')]} auto={false} />
        </div>
        {profile.role === 'repairer' ? <RepairerHistory /> : <CourseHistory role={profile.role} />}
      </main>
    </>
  )
}

function Empty() {
  return (
    <div className="card empty-state">
      <IconHistory size={40} className="gold-text" />
    </div>
  )
}

function Loading() {
  return (
    <div className="dots">
      <span />
      <span />
      <span />
    </div>
  )
}

function CourseHistory({ role }: { role: Role }) {
  const { user } = useSession()
  const field = role === 'courier' ? 'courierUid' : 'sellerUid'
  const { value: courses, ready } = useMyCourses(field, user?.uid)
  if (!ready) return <Loading />
  if (!courses.length) return <Empty />
  return (
    <Days
      groups={groupByDay(courses, (c) => c.createdAt)}
      total={(items: Course[]) =>
        items.filter((c) => c.status === 'livree' || c.status === 'cloturee').reduce((s, c) => s + courseAmount(c, role).value, 0)
      }
      row={(c: Course) => <CourseRow course={c} role={role} />}
    />
  )
}

/** Réparateur : ses achats (−) et, s'il vend à ses collègues, ses ventes (+), mêlés par jour. */
type RepairerItem = { id: string; at: PartRequest['createdAt']; buy?: PartRequest; sell?: Course }
const finished = (s: string) => s === 'livree' || s === 'cloturee'

function RepairerHistory() {
  const { user } = useSession()
  const { requests, loading } = useMyRequests(user?.uid)
  const { value: sales, ready } = useMyCourses('sellerUid', user?.uid)
  if (loading || !ready) return <Loading />
  const items: RepairerItem[] = [
    ...requests.map((r) => ({ id: `r-${r.id}`, at: r.createdAt, buy: r })),
    ...sales.map((c) => ({ id: `c-${c.id}`, at: c.createdAt, sell: c })),
  ].sort((a, b) => (b.at?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.at?.toMillis() ?? Number.MAX_SAFE_INTEGER))
  if (!items.length) return <Empty />
  return (
    <Days
      groups={groupByDay(items, (x) => x.at)}
      // Net du jour : ventes − achats (signe affiché selon le résultat).
      total={(list: RepairerItem[]) =>
        list.reduce((s, x) => {
          if (x.sell && finished(x.sell.status)) return s + x.sell.piecePrice
          if (x.buy && finished(x.buy.status)) return s - (x.buy.amountToCollect ?? 0)
          return s
        }, 0)
      }
      row={(x: RepairerItem) => (x.sell ? <CourseRow course={x.sell} role="seller" /> : <RequestRow request={x.buy!} />)}
    />
  )
}

function Days<T extends { id: string }>({
  groups,
  total,
  row,
}: {
  groups: { key: string; label: string; phrase: 'aujourdhui' | 'hier' | null; items: T[] }[]
  total: (items: T[]) => number
  row: (x: T) => React.ReactNode
}) {
  return (
    <motion.div className="history-days" variants={cascade} initial="initial" animate="animate">
      {groups.map((g) => {
        const net = total(g.items)
        // Total signé : négatif = dépensé (réparateur qui achète), positif = gagné.
        const t = Math.abs(net)
        const shown: '+' | '−' = net < 0 ? '−' : '+'
        return (
          <motion.section key={g.key} className="history-day" variants={listItem}>
            <div className="history-day-head">
              <h2>{g.label}</h2>
              {g.phrase && <AudioHint segments={[p(g.phrase)]} auto={false} />}
              {t > 0 && (
                <b className={`history-day-total ${shown === '+' ? 'is-in' : 'is-out'}`}>
                  {shown}
                  {t.toLocaleString('fr-FR')} F
                </b>
              )}
            </div>
            <ul className="tx-list">
              {g.items.map((x) => (
                <li key={x.id}>{row(x)}</li>
              ))}
            </ul>
          </motion.section>
        )
      })}
    </motion.div>
  )
}
