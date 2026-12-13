// Écran coursier : attente de validation, puis Disponible / Pas disponible (courses : phase 5).
import { doc, updateDoc } from 'firebase/firestore'
import { motion } from 'motion/react'
import { useSession } from '../../app/session'
import { db } from '../../lib/firebase'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { Header } from '../../components/Header'
import { AlarmGate } from '../../components/AlarmGate'
import { AudioHint } from '../../components/AudioHint'
import { IconCourier, IconHourglass } from '../../components/icons'
import { spring } from '../../motion/variants'

export function CourierHome() {
  const { user, profile } = useSession()
  const c = profile?.courier
  if (!user || !c) return null

  if (c.status !== 'active') {
    return (
      <>
        <Header />
        <main className="screen screen-center">
          <motion.div animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 2.4 }}>
            <IconHourglass size={80} style={{ color: 'var(--wait)' }} />
          </motion.div>
          <h1 className="title">{c.status === 'pending' ? 'En attente' : 'Suspendu'}</h1>
          <AudioHint segments={[p('attente_admin')]} />
        </main>
      </>
    )
  }

  const toggle = async () => {
    await updateDoc(doc(db, 'users', user.uid), { 'courier.available': !c.available })
    void playSound(c.available ? 'tap' : 'success')
  }
  return (
    <>
      <Header />
      <main className="screen">
        <AlarmGate />
        <motion.button
          type="button"
          className={`availability ${c.available ? 'is-on' : 'is-off'}`}
          whileTap={{ scale: 0.95 }}
          transition={spring}
          onClick={toggle}
          aria-pressed={c.available}
        >
          <IconCourier size={72} />
          <span>{c.available ? 'Disponible' : 'Pas disponible'}</span>
        </motion.button>
      </main>
    </>
  )
}
