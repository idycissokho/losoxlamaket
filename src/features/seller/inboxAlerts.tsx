// Alarmes et liste des demandes reçues, partagées par le boutiquier et le réparateur qui vend une pièce
// à un collègue (décision du porteur, déc. 2026) : même alarme, même carte, même page /vente/:id.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { announce } from '../../lib/audio'
import { partLabel } from '../../lib/parts'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'
import { notifyLocal, VIBRATE } from '../../lib/notify'
import { listItem } from '../../motion/variants'
import { newRequestAnnouncement } from './announce'
import { SellerRequestRow, type Answer } from './SellerRows'

/**
 * Nouvelles demandes (pas celles déjà là au chargement) : alarme, puis annonce wolof, halo pulsé.
 * Appli en arrière-plan : notification du téléphone en plus (même tag que le push, pas de doublon).
 * Renvoie les demandes « fraîches » (animées en arrivant).
 */
export function useNewRequestAlerts(
  requests: PartRequest[],
  ready: boolean,
  isNew: (id: string) => boolean,
  offline: boolean,
): Set<string> {
  const alerted = useRef<Set<string>>(new Set())
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!ready) return
    const added = requests.filter((r) => isNew(r.id) && !alerted.current.has(r.id))
    if (!added.length) return
    added.forEach((r) => alerted.current.add(r.id))
    // Hors ligne : pas d'alarme (la liste se met à jour quand même).
    if (!offline) {
      const r = added[0]
      void announce(newRequestAnnouncement(r), { alarm: 'newRequest' })
      notifyLocal({
        title: `${r.audience === 'repairers' ? '🔧' : '🔔'} ${partLabel(r.partId, r.partName)} · ${r.modelName}`,
        body: `📍 Place ${r.repairerPlace}`,
        tag: `req-${r.id}`,
        url: '/',
        vibrate: VIBRATE.newRequest,
      })
    }
    const ids = new Set(added.map((r) => r.id))
    queueMicrotask(() => setFresh(ids))
    const t = setTimeout(() => setFresh(new Set()), 2400)
    return () => clearTimeout(t)
  }, [requests, ready, offline, isNew])
  return fresh
}

/** Offre acceptée : « Préparez la pièce », puis la page de la vente (le traitement se fait là). */
export function useAcceptedAlerts(accepted: PartRequest[], ready: boolean) {
  const nav = useNavigate()
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!ready) return
    if (!seen.current) {
      seen.current = new Set(accepted.map((r) => r.id))
      return
    }
    const added = accepted.filter((r) => !seen.current!.has(r.id))
    added.forEach((r) => seen.current!.add(r.id))
    const r = added[0]
    if (!r) return
    // « Waajal pees bi » (préparez la pièce) + pièce ; sans coursier actif : « Amul coursier…, yaa koy yóbbu ».
    const part = { tech: partLabel(r.partId, r.partName) }
    void announce(r.noCourier ? [p('prepare'), part, p('aucun_coursier')] : [p('prepare'), part], { alarm: 'course' })
    notifyLocal({
      title: `✅ ${part.tech} · ${r.modelName}`,
      body: `📍 Place ${r.repairerPlace}`,
      tag: `course-${r.courseId}`,
      url: '/',
      vibrate: VIBRATE.deliverNow,
    })
    nav(`/vente/${r.id}`)
  }, [accepted, ready, nav])
}

/** Demandes reçues : sans réponse en grande carte d'alerte, déjà chiffrées en ligne simple. */
export function InboxList({
  requests,
  fresh,
  onAnswer,
}: {
  requests: PartRequest[]
  fresh: Set<string>
  onAnswer: (id: string, a: Answer) => void
}) {
  return (
    <ul className="tx-list">
      <AnimatePresence initial={false}>
        {requests.map((r) => (
          <motion.li
            key={r.id}
            layout
            variants={listItem}
            initial={fresh.has(r.id) ? { opacity: 0, y: -60, scale: 0.9 } : 'initial'}
            animate={
              fresh.has(r.id) ? { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 420, damping: 22 } } : 'animate'
            }
            exit="exit"
          >
            <SellerRequestRow request={r} fresh={fresh.has(r.id)} onAnswer={onAnswer} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}
