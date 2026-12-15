// Accueil réparateur, comme Orange Money : carte du jour (payé aujourd'hui, carré Photo), services
// (Commander en or → arène des marques, Rechercher, Historique), demandes en cours avec leur étape, Récent.
import { motion } from 'motion/react'
import { useSession } from '../../app/session'
import { p } from '../../lib/phrases'
import { isToday } from '../../lib/courses'
import { ACTIVE, useExpireWatch, useMyRequests } from '../../lib/requests'
import { Header } from '../../components/Header'
import { NotifyButton } from '../../components/NotifyButton'
import { IconCheck, IconHistory, IconHourglass, IconPhone, IconSearch } from '../../components/icons'
import { listItem } from '../../motion/variants'
import { DayCard } from '../../components/home/DayCard'
import { Section } from '../../components/home/Section'
import { RequestRow } from '../../components/home/Rows'
import { Services } from '../../components/home/Services'

export function RepairerHome() {
  const { user } = useSession()
  const { requests } = useMyRequests(user?.uid)
  const active = requests.filter((r) => ACTIVE.includes(r.status))
  useExpireWatch(active)
  const recent = requests.filter((r) => !ACTIVE.includes(r.status)).slice(0, 3)
  const doneToday = requests.filter((r) => (r.status === 'livree' || r.status === 'cloturee') && isToday(r.updatedAt))
  const paid = doneToday.reduce((s, r) => s + (r.amountToCollect ?? 0), 0)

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

        {/* Services comme Orange Money : « Commander » en or (il ouvre l'arène des marques, §7.2). */}
        <Services
          items={[
            { label: 'Commander', to: '/demande', icon: <IconPhone size={30} />, main: true },
            { label: 'Rechercher', to: '/rechercher', icon: <IconSearch size={26} />, tone: 'move' },
            { label: 'Historique', to: '/historique', icon: <IconHistory size={26} />, tone: 'ok' },
          ]}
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
