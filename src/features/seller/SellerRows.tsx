// Ligne d'une demande sur l'accueil boutiquier (comme une ligne Wave) : toucher → page de traitement /vente/:id.
import { useEffect } from 'react'
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import { fmtTime } from '../../lib/courseSteps'
import { useMyOffer } from '../../lib/offers'
import { PART_LABELS } from '../../lib/parts'
import type { PartRequest } from '../../lib/requests'
import { PartIcon } from '../../components/PartIcon'
import { IconBell, IconHourglass } from '../../components/icons'

export type Answer = 'none' | 'priced' | 'no'

export function SellerRequestRow({
  request: r,
  fresh,
  onAnswer,
}: {
  request: PartRequest
  fresh: boolean
  onAnswer: (id: string, a: Answer) => void
}) {
  const { user } = useSession()
  const myOffer = useMyOffer(r.id, user?.uid)
  const answer: Answer | null = myOffer === undefined ? null : !myOffer ? 'none' : myOffer.available ? 'priced' : 'no'
  useEffect(() => {
    if (answer) onAnswer(r.id, answer)
  }, [answer, r.id, onAnswer])
  return (
    <Link to={`/vente/${r.id}`} className={`tx-row${fresh ? ' alarm-pulse' : ''}${answer === 'none' ? ' is-new' : ''}`}>
      <span className="tx-icon">
        <PartIcon part={r.partId} size={28} />
      </span>
      <span className="tx-main">
        <b className="tx-title">{r.modelName}</b>
        <span className="tx-sub">
          {PART_LABELS[r.partId] ?? r.partId} · 🔧 {r.repairerPlace}
        </span>
        <span className="tx-time">{fmtTime(r.createdAt, false)}</span>
      </span>
      <span className="tx-side">
        {myOffer?.available ? (
          <>
            <b className="tx-amount">{(myOffer.price ?? 0).toLocaleString('fr-FR')} F</b>
            <span className="row-pill is-wait">
              <IconHourglass size={18} /> Attente
            </span>
          </>
        ) : (
          <span className="row-pill is-new">
            <IconBell size={18} /> Nouveau
          </span>
        )}
      </span>
    </Link>
  )
}
