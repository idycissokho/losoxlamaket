// Accueil réparateur, rangé comme Wave / Orange Money : carte du jour (payé aujourd'hui),
// rangée de gros boutons ronds (Demander, Photo, Historique), mes marques (comme les contacts favoris),
// demandes en cours avec leur étape, puis Récent. L'arène des marques s'ouvre avec « Demander ».
import { motion } from 'motion/react'
import { Link, useNavigate } from 'react-router'
import type { ReactNode } from 'react'
import { useSession } from '../../app/session'
import { p } from '../../lib/phrases'
import { useBrands } from '../../lib/catalog'
import { isToday } from '../../lib/courses'
import { ACTIVE, useMyRequests } from '../../lib/requests'
import { Header } from '../../components/Header'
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

  // Mes marques : celles que je demande le plus d'abord (comme les contacts favoris de Wave).
  const uses = new Map<string, number>()
  requests.forEach((r) => uses.set(r.brandId, (uses.get(r.brandId) ?? 0) + 1))
  const myBrands = [...brands].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0)).slice(0, 8)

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

        <nav className="quick-actions" aria-label="Actions">
          <QuickAction to="/demande" label="Demander" voice="demander" main>
            <IconPhone size={34} />
            <IconBolt size={18} className="qa-bolt" />
          </QuickAction>
          <QuickAction to="/identifier" label="Photo" voice="identifier">
            <IconCamera size={32} />
          </QuickAction>
          <QuickAction to="/historique" label="Historique" voice="historique">
            <IconHistory size={32} />
          </QuickAction>
        </nav>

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

        {myBrands.length > 0 && (
          <Section icon={<IconPhone size={26} />} title="Mes marques" voice={[p('mes_marques')]}>
            <ul className="fav-brands">
              {myBrands.map((b) => (
                <li key={b.id}>
                  <BrandBadge brand={b} size={64} onClick={() => nav(`/demande?brandId=${b.id}`)} />
                  <span className="fav-name">{b.name}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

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
