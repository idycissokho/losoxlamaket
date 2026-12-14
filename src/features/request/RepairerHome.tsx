// Accueil réparateur : l'arène. Au centre « Demander », autour les marques (lues dans Firestore).
import { motion } from 'motion/react'
import { Link, useNavigate } from 'react-router'
import { useSession } from '../../app/session'
import { p } from '../../lib/phrases'
import { useBrands } from '../../lib/catalog'
import { ACTIVE, useMyRequests } from '../../lib/requests'
import { Header } from '../../components/Header'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { Circle } from '../../components/Circle'
import { NotifyButton } from '../../components/NotifyButton'
import { IconBolt, IconCamera, IconHourglass, IconPhone } from '../../components/icons'
import { spring } from '../../motion/variants'
import { RoleCard } from '../../components/RoleBadge'

export function RepairerHome() {
  const nav = useNavigate()
  const { user } = useSession()
  const { brands } = useBrands()
  const { requests } = useMyRequests(user?.uid)
  const active = requests.filter((r) => ACTIVE.includes(r.status)).length
  return (
    <>
      <Header />
      <main className="screen">
        <RoleCard />
        <div className="step-head">
          <h1 className="title">Demander</h1>
          <AudioHint segments={[p('demander')]} />
        </div>
        <Circle
          progress={0}
          center={
            <motion.button
              type="button"
              className="center-btn"
              whileTap={{ scale: 0.94 }}
              transition={spring}
              onClick={() => nav('/demande')}
            >
              <span className="halo" />
              <span className="center-icon">
                <IconPhone size={40} />
                <IconBolt size={22} className="center-bolt" />
              </span>
              Demander
            </motion.button>
          }
          items={brands.slice(0, 10).map((b) => ({
            id: b.id,
            node: <BrandBadge brand={b} size={64} onClick={() => nav(`/demande?brandId=${b.id}`)} />,
          }))}
        />
        <div className="home-actions">
          <Link to="/identifier" className="btn btn-wide">
            <IconCamera size={28} className="gold-text" /> Photo
          </Link>
          <Link to="/demandes" className="btn btn-wide home-history">
            <IconHourglass size={26} className="gold-text" /> Demandes
            {active > 0 && <span className="count-badge">{active}</span>}
          </Link>
        </div>
        <NotifyButton />
      </main>
    </>
  )
}
