// Accueil réparateur, comme Orange Money : carte du jour (payé aujourd'hui, carré Photo), services
// (Commander en or → arène des marques, Rechercher, Historique), demandes en cours avec leur étape, Récent.
import { useCallback, useState } from 'react'
import { motion } from 'motion/react'
import { useSession } from '../../app/session'
import { p } from '../../lib/phrases'
import { isToday } from '../../lib/courses'
import { ACTIVE, useExpireWatch, useMyRequests } from '../../lib/requests'
import { Header } from '../../components/Header'
import { NotifyButton } from '../../components/NotifyButton'
import { IconCheck, IconHistory, IconHourglass, IconPhone, IconRepairer, IconSearch } from '../../components/icons'
import { useRepairerInbox, useSellerAccepted } from '../../lib/offers'
import { InboxList, useAcceptedAlerts, useNewRequestAlerts } from '../seller/inboxAlerts'
import type { Answer } from '../seller/SellerRows'
import '../seller/seller.css'
import { listItem } from '../../motion/variants'
import { DayCard } from '../../components/home/DayCard'
import { Section } from '../../components/home/Section'
import { RequestRow } from '../../components/home/Rows'
import { Services } from '../../components/home/Services'

export function RepairerHome() {
  const { user, profile } = useSession()
  const { requests } = useMyRequests(user?.uid)
  // Demandes de ses collègues (décision du porteur, déc. 2026) : même alarme et même carte que le boutiquier.
  const offline = profile?.online === false
  const peers = useRepairerInbox(user?.uid)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const onAnswer = useCallback((id: string, a: Answer) => setAnswers((s) => (s[id] === a ? s : { ...s, [id]: a })), [])
  const rank = (id: string) => (answers[id] === 'priced' ? 1 : 0)
  const inbox = offline ? [] : peers.requests.filter((r) => answers[r.id] !== 'no').sort((a, b) => rank(a.id) - rank(b.id))
  const fresh = useNewRequestAlerts(peers.requests, peers.ready, peers.isNew, offline)
  // Pièces qu'il vend et que le collègue a acceptées : la page de la vente s'ouvre (comme chez le boutiquier).
  const { list: selling, ready: sellingReady } = useSellerAccepted(user?.uid)
  useAcceptedAlerts(selling, sellingReady)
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

        {inbox.length > 0 && (
          <Section
            id="collegues"
            icon={<IconRepairer size={26} />}
            title="Un réparateur cherche"
            count={inbox.filter((r) => rank(r.id) === 0).length}
            tone="move"
            voice={[p('nouvelle')]}
          >
            <InboxList requests={inbox} fresh={fresh} onAnswer={onAnswer} />
          </Section>
        )}

        {selling.length > 0 && (
          <Section icon={<IconCheck size={26} />} title="Mes ventes" count={selling.length} tone="ok" voice={[p('prepare')]}>
            <ul className="tx-list">
              {selling.map((r) => (
                <li key={r.id}>
                  <RequestRow request={r} to={`/vente/${r.id}`} noAmount />
                </li>
              ))}
            </ul>
          </Section>
        )}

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
