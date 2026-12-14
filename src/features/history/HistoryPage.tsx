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
      sign="+"
      row={(c: Course) => <CourseRow course={c} role={role} />}
    />
  )
}

function RepairerHistory() {
  const { user } = useSession()
  const { requests, loading } = useMyRequests(user?.uid)
  if (loading) return <Loading />
  if (!requests.length) return <Empty />
  return (
    <Days
      groups={groupByDay(requests, (r) => r.createdAt)}
      total={(items: PartRequest[]) =>
        items.filter((r) => r.status === 'livree' || r.status === 'cloturee').reduce((s, r) => s + (r.amountToCollect ?? 0), 0)
      }
      sign="−"
      row={(r: PartRequest) => <RequestRow request={r} />}
    />
  )
}

function Days<T extends { id: string }>({
  groups,
  total,
  sign,
  row,
}: {
  groups: { key: string; label: string; phrase: 'aujourdhui' | 'hier' | null; items: T[] }[]
  total: (items: T[]) => number
  sign: '+' | '−'
  row: (x: T) => React.ReactNode
}) {
  return (
    <motion.div className="history-days" variants={cascade} initial="initial" animate="animate">
      {groups.map((g) => {
        const t = total(g.items)
        return (
          <motion.section key={g.key} className="history-day" variants={listItem}>
            <div className="history-day-head">
              <h2>{g.label}</h2>
              {g.phrase && <AudioHint segments={[p(g.phrase)]} auto={false} />}
              {t > 0 && (
                <b className={`history-day-total ${sign === '+' ? 'is-in' : 'is-out'}`}>
                  {sign}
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
