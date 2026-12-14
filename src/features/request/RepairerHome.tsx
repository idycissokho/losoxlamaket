// Accueil réparateur : carte du jour comme Wave (payé aujourd'hui), demandes en cours avec leur étape,
// l'arène (Demander au centre, marques autour, les plus demandées d'abord), raccourcis ronds Photo et
// Historique, puis Récent.
import { motion } from 'motion/react'
import { Link, useNavigate } from 'react-router'
import type { ReactNode } from 'react'
import { useSession } from '../../app/session'
import { p } from '../../lib/phrases'
import { useBrands } from '../../lib/catalog'
import { isToday } from '../../lib/courses'
import { ACTIVE, useMyRequests } from '../../lib/requests'
import { Header } from '../../components/Header'
import { Circle } from '../../components/Circle'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { NotifyButton } from '../../components/NotifyButton'
import { IconBolt, IconCamera, IconCheck, IconHistory, IconHourglass, IconPhone } from '../../components/icons'
import { listItem, spring } from '../../motion/variants'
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
  const doneToday = requests.filter((r) => (r.status === 'livree' || r.status === 'cloturee') && isToday(r.updatedAt))
  const paid = doneToday.reduce((s, r) => s + (r.amountToCollect ?? 0), 0)

  // Les marques que je demande le plus d'abord (comme les contacts favoris de Wave).
  const uses = new Map<string, number>()
  requests.forEach((r) => uses.set(r.brandId, (uses.get(r.brandId) ?? 0) + 1))
  const myBrands = [...brands].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0)).slice(0, 10)

  return (
    <>
      <Header />
      <main className="screen home">
        <DayCard
          value={paid.toLocaleString('fr-FR')}
          unit="F"
          label="Payé aujourd'hui"
          side={
            <>
              <IconCheck size={22} /> {doneToday.length}
            </>
          }
          voice={[p('depense_jour'), { amount: paid }]}
        />

        {active.length > 0 && (
          <Section icon={<IconHourglass size={26} />} title="En cours" count={active.length} tone="move" voice={[p('en_cours')]}>
            <ul className="tx-list">
              {active.map((r) => (
                <motion.li key={r.id} variants={listItem} initial="initial" animate="animate">
                  <RequestRow request={r} steps />
                </motion.li>
              ))}
            </ul>
          </Section>
        )}

        {/* L'arène (§7.2) : Demander au centre, mes marques autour (les plus demandées d'abord). */}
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
          items={myBrands.map((b) => ({
            id: b.id,
            node: <BrandBadge brand={b} size={64} onClick={() => nav(`/demande?brandId=${b.id}`)} />,
          }))}
        />

        <nav className="quick-actions is-two" aria-label="Actions">
          <QuickAction to="/identifier" label="Photo" voice="identifier">
            <IconCamera size={32} />
          </QuickAction>
          <QuickAction to="/historique" label="Historique" voice="historique">
            <IconHistory size={32} />
          </QuickAction>
        </nav>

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

/** Gros bouton rond + mot dessous, comme les raccourcis de Wave. Le son se joue au toucher du haut-parleur. */
function QuickAction({
  to,
  label,
  voice,
  main,
  children,
}: {
  to: string
  label: string
  voice: Parameters<typeof p>[0]
  main?: boolean
  children: ReactNode
}) {
  return (
    <div className="qa">
      <motion.div whileTap={{ scale: 0.92 }} transition={spring}>
        <Link to={to} className={`qa-btn${main ? ' is-main' : ''}`} aria-label={label}>
          {main && <span className="qa-halo" aria-hidden="true" />}
          {children}
        </Link>
      </motion.div>
      <span className="qa-label">{label}</span>
      <AudioHint segments={[p(voice)]} auto={false} />
    </div>
  )
}
