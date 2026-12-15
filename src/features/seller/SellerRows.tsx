// Demande sur l'accueil boutiquier : sans réponse → grande carte d'alerte ; déjà chiffrée → ligne (comme Wave).
// Toucher → page de traitement /vente/:id.
import { useEffect } from 'react'
import { Link } from 'react-router'
import { useSession } from '../../app/session'
import { fmtTime } from '../../lib/courseSteps'
import { REQUEST_TTL_MIN, useMyOffer } from '../../lib/offers'
import { PART_LABELS } from '../../lib/parts'
import type { PartRequest } from '../../lib/requests'
import { PartIcon } from '../../components/PartIcon'
import { IconBell, IconHourglass, IconPlace, IconRepairer, IconTrash } from '../../components/icons'
import { RowMenu, type RowAction } from '../../components/RowMenu'
import { hideItem } from '../../lib/hidden'
import { playSound } from '../../lib/sounds'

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
  // Menu ⋯ « Supprimer » : la demande quitte mon accueil (les autres boutiques la voient toujours).
  const del: RowAction[] = user
    ? [
        {
          label: 'Supprimer',
          danger: true,
          icon: <IconTrash size={20} />,
          run: async () => {
            await hideItem(user.uid, r.id, 'request')
            void playSound('tap')
          },
        },
      ]
    : []
  // Pas encore répondu : grande carte d'alerte, bien visible (décision du porteur, déc. 2026).
  if (answer === 'none') return <NewRequestCard request={r} fresh={fresh} menu={del} />
  return (
    <Link to={`/vente/${r.id}`} className={`tx-row${fresh ? ' alarm-pulse' : ''}`}>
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
            <span className="tx-pill-row">
              <span className="row-pill is-wait">
                <IconHourglass size={18} /> Attente
              </span>
              <RowMenu actions={del} />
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

const QUALITY_LABEL: Record<string, string> = { original: 'Original', copie: 'Copie', any: 'Peu importe' }

/** Demande sans réponse : bandeau « Nouvelle demande » (cloche qui bouge), pièce en grand, réparateur + place,
 *  barre de temps qui se vide en 20 min (la demande quitte ensuite l'accueil), bouton « Répondre ». */
function NewRequestCard({ request: r, fresh, menu }: { request: PartRequest; fresh: boolean; menu: RowAction[] }) {
  const age = r.createdAt ? Math.max(0, (Date.now() - r.createdAt.toMillis()) / 1000) : 0
  return (
    <Link
      to={`/vente/${r.id}`}
      className={`card new-req${fresh ? ' alarm-pulse' : ''}`}
      aria-label={`Nouvelle demande : ${r.modelName}, ${PART_LABELS[r.partId] ?? r.partId}`}
    >
      <span className="nr-head">
        <span className="nr-tag">
          <IconBell size={18} className="nr-bell" /> Nouvelle demande
        </span>
        <span className="nr-head-side">
          <span className="nr-time">{fmtTime(r.createdAt, false)}</span>
          <RowMenu actions={menu} />
        </span>
      </span>
      <span className="oc-timer nr-timer" aria-hidden="true">
        <span style={{ animationDuration: `${REQUEST_TTL_MIN * 60}s`, animationDelay: `-${age}s` }} />
      </span>
      <span className="nr-body">
        <span className="nr-part">
          <PartIcon part={r.partId} size={32} />
        </span>
        <span className="nr-what">
          <b>{r.modelName}</b>
          <span className="nr-part-name">
            {PART_LABELS[r.partId] ?? r.partId}
            {r.quality && <em className="nr-quality">{QUALITY_LABEL[r.quality] ?? r.quality}</em>}
          </span>
          <span className="nr-from">
            <IconRepairer size={16} /> {r.repairerName}
            <span className="nr-place">
              <IconPlace size={14} /> {r.repairerPlace}
            </span>
          </span>
        </span>
      </span>
      <span className="btn btn-primary nr-btn">Répondre ›</span>
    </Link>
  )
}
