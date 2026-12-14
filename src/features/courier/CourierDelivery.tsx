// Page de traitement d'une course (/livraison/:id) : tout se fait ici, pas sur l'accueil.
// Aller chercher la pièce → l'apporter → code à 4 chiffres ; livrée (ou abandonnée) → retour à l'accueil.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate, useParams } from 'react-router'
import { useSession } from '../../app/session'
import { useCourse } from '../../lib/courses'
import { Confetti } from '../../components/Confetti'
import { Header } from '../../components/Header'
import { IconCheck } from '../../components/icons'
import { spring } from '../../motion/variants'
import { ActiveCourse } from './ActiveCourse'
import './courier.css'

export function CourierDelivery() {
  const { id } = useParams()
  const nav = useNavigate()
  const { user } = useSession()
  const { value: course, ready } = useCourse(id)
  const [delivered, setDelivered] = useState<number | null>(null)
  const mine = !!course && course.courierUid === user?.uid && (course.status === 'prise' || course.status === 'piece_recuperee')

  // Plus à lui (abandonnée, reprise, finie ailleurs) : retour à l'accueil.
  useEffect(() => {
    if (!ready || mine || delivered !== null) return
    const t = setTimeout(() => nav('/', { replace: true }), 2500)
    return () => clearTimeout(t)
  }, [ready, mine, delivered, nav])

  return (
    <>
      <Header back="/" />
      <main className="screen">
        <AnimatePresence>
          {delivered !== null && <DeliveredBanner key="ok" amount={delivered} onDone={() => nav('/', { replace: true })} />}
        </AnimatePresence>
        {course && mine && delivered === null && <ActiveCourse course={course} onDelivered={setDelivered} />}
        {!ready && (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        )}
      </main>
    </>
  )
}

function DeliveredBanner({ amount, onDone }: { amount: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <motion.div
      className="card delivered-banner"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={spring}
    >
      <Confetti />
      <span className="check-burst">
        <IconCheck size={44} />
      </span>
      <div className="amount">
        {amount.toLocaleString('fr-FR')} <small>F</small>
      </div>
    </motion.div>
  )
}
