// Historique des demandes du réparateur, en temps réel.
import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import { useMyRequests } from '../../lib/requests'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { StatusPill } from '../../components/StatusPill'
import { IconBolt, IconHourglass } from '../../components/icons'
import { cascade, listItem } from '../../motion/variants'
import './request.css'

export function MyRequests() {
  const { user } = useSession()
  const { requests, loading } = useMyRequests(user?.uid)
  return (
    <>
      <Header back="/" />
      <main className="screen">
        <div className="step-head">
          <IconHourglass size={34} className="gold-text" />
          <h1 className="title">Demandes</h1>
          <AudioHint segments={[p('mes_demandes')]} />
        </div>
        {loading ? (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        ) : requests.length === 0 ? (
          <Link to="/demande" className="btn btn-primary btn-wide">
            <IconBolt size={26} /> Demander
          </Link>
        ) : (
          <motion.ul className="request-list" variants={cascade} initial="initial" animate="animate">
            <AnimatePresence initial={false}>
              {requests.map((r) => (
                <motion.li key={r.id} variants={listItem} exit="exit" layout>
                  <Link to={`/demandes/${r.id}`} className="request-row card">
                    <span className="request-part">
                      <PartIcon part={r.partId} size={34} />
                    </span>
                    <span className="request-info">
                      <b>{r.modelName}</b>
                      <span className="label">{PART_LABELS[r.partId] ?? r.partId}</span>
                    </span>
                    <StatusPill status={r.status} />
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
