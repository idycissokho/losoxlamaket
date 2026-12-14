// Historique (boutiquier : ses ventes ; coursier : ses courses) : toucher une ligne ouvre tout le détail.
import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import { useMyCourses } from '../../lib/courses'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { CourseStatusPill } from '../../components/CourseTimeline'
import { fmtTime } from '../../lib/courseSteps'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { IconHistory } from '../../components/icons'
import { cascade, listItem } from '../../motion/variants'
import './history.css'

export function HistoryPage() {
  const { user, profile } = useSession()
  const field = profile?.role === 'courier' ? 'courierUid' : profile?.role === 'repairer' ? 'repairerUid' : 'sellerUid'
  const { value: courses, ready } = useMyCourses(field, user?.uid)
  const money = (n: number) => n.toLocaleString('fr-FR')
  return (
    <>
      <Header back="/" />
      <main className="screen">
        <div className="step-head">
          <IconHistory size={34} className="gold-text" />
          <h1 className="title">Historique</h1>
          <AudioHint segments={[p('historique')]} auto={false} />
        </div>
        {!ready ? (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        ) : courses.length === 0 ? (
          <div className="card empty-state">
            <IconHistory size={40} className="gold-text" />
          </div>
        ) : (
          <motion.ul className="history-list" variants={cascade} initial="initial" animate="animate">
            <AnimatePresence initial={false}>
              {courses.map((c) => (
                <motion.li key={c.id} variants={listItem} exit="exit">
                  <Link to={`/courses/${c.id}`} className="card history-row">
                    <span className="request-part">
                      <PartIcon part={c.partId} size={32} />
                    </span>
                    <span className="history-info">
                      <b>{c.modelName}</b>
                      <span className="label">{PART_LABELS[c.partId] ?? c.partId}</span>
                      <span className="history-date">{fmtTime(c.createdAt)}</span>
                    </span>
                    <span className="history-side">
                      <b className="history-amount">
                        {money(profile?.role === 'courier' ? c.fee : profile?.role === 'seller' ? c.piecePrice : c.amountToCollect)} F
                      </b>
                      <CourseStatusPill status={c.status} />
                    </span>
                  </Link>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </main>
    </>
  )
}
