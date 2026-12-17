// Page de traitement d'une vente (/vente/:id) : tout se gère ici, pas sur l'accueil.
// Demande ouverte → répondre (Dispo + prix, ou Pas en stock), puis retour à l'accueil.
// Offre acceptée → préparer, choisir qui livre, remettre, encaisser ; vente clôturée → retour à l'accueil.
import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { useNavigate, useParams } from 'react-router'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { useParts } from '../../lib/catalog'
import { useCourse } from '../../lib/courses'
import { p } from '../../lib/phrases'
import { useRequest } from '../../lib/requests'
import { AudioHint } from '../../components/AudioHint'
import { Confetti } from '../../components/Confetti'
import { Header } from '../../components/Header'
import { IconCheck, IconClose } from '../../components/icons'
import { spring } from '../../motion/variants'
import { InboxCard } from './InboxCard'
import { PrepareCard } from './PrepareCard'
import './seller.css'

const OPEN = ['envoyee', 'offres_recues']
const BACK_HOME_MS = 2500

export function SellerDeal() {
  const { id } = useParams()
  const nav = useNavigate()
  const { user } = useSession()
  const { request: r, loading } = useRequest(id)
  const { value: course } = useCourse(r?.courseId)
  const parts = useParts({ all: true })
  const photo = r ? parts.find((pt) => pt.id === r.partId)?.photo : null

  const open = !!r && OPEN.includes(r.status)
  const mine = !!r && !!user && r.acceptedSellerUid === user.uid
  const done = course?.status === 'cloturee'
  const gone = !loading && (!r || (!open && !mine))

  // Vente terminée pendant qu'il regarde (ou demande partie ailleurs) : retour à l'accueil.
  const wasDone = useRef<boolean | null>(null)
  useEffect(() => {
    if (!course && !gone) return
    if (wasDone.current === null) {
      wasDone.current = done
      if (!gone) return
    }
    if ((done && !wasDone.current) || gone) {
      if (gone) void announce([p('deja_prise')], { alarm: 'error' })
      const t = setTimeout(() => nav('/', { replace: true }), BACK_HOME_MS)
      return () => clearTimeout(t)
    }
  }, [done, gone, course, nav])

  return (
    <>
      <Header back="/" />
      <main className="screen deal">
        {loading ? (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        ) : gone ? (
          <motion.div
            className="card empty-state"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={spring}
          >
            <IconClose size={56} className="no-text" />
            <AudioHint segments={[p('deja_prise')]} auto={false} />
          </motion.div>
        ) : open ? (
          <InboxCard request={r!} fresh={false} partPhoto={photo} onSent={() => setTimeout(() => nav('/', { replace: true }), 1200)} />
        ) : (
          <>
            {done && (
              <motion.div
                className="card deal-done"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={spring}
              >
                <Confetti />
                <span className="check-burst">
                  <IconCheck size={44} />
                </span>
              </motion.div>
            )}
            <PrepareCard request={r!} partPhoto={photo} />
          </>
        )}
      </main>
    </>
  )
}
