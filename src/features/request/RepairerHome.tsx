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
import { IconBolt, IconCamera, IconHistory, IconHourglass, IconPhone } from '../../components/icons'
import { spring } from '../../motion/variants'
import { DayCard } from '../../components/home/DayCard'
import { Section } from '../../components/home/Section'
import { RequestRow } from '../../components/home/Rows'

export function RepairerHome() {
  const nav = useNavigate()
  const { user } = useSession()
  const { brands } = useBrands()
  const { requests } = useMyRequests(user?.uid)
  const active = requests.filter((r) => ACTIVE.includes(r.status))
  const recent = requests.filter((r) => !ACTIVE.includes(r.status)).slice(0, 3)
  return (
    <>
      <Header />
      <main className="screen home">
        <DayCard
          value={String(active.length)}
          label="En cours"
          side={<IconHourglass size={26} />}
          voice={[p('mes_demandes'), { digits: String(active.length) }]}
        />

        {active.length > 0 && (
          <Section icon={<IconHourglass size={26} />} title="En cours" count={active.length} tone="move" voice={[p('en_cours')]}>
            <ul className="tx-list">
              {active.map((r) => (
                <li key={r.id}>
                  <RequestRow request={r} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        <div className="step-head">
          <h2 className="title">Demander</h2>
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
        </div>
        <NotifyButton />

        {recent.length > 0 && (
          <Section icon={<IconHistory size={26} />} title="Récent" voice={[p('recent')]} more="/historique">
            <ul className="tx-list">
              {recent.map((r) => (
                <li key={r.id}>
                  <RequestRow request={r} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>
    </>
  )
}
