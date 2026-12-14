// Carte d'une demande vue par le boutiquier (refonte) : photo envoyée + photo du modèle + photo de la pièce,
// qualité voulue, et la place du réparateur en très gros chiffres. Utilisée par la boîte de réception et « À préparer ».
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useModel } from '../../lib/catalog'
import { PART_LABELS } from '../../lib/parts'
import type { PartRequest } from '../../lib/requests'
import { ModelPhoto } from '../../components/ModelPhoto'
import { PartPhoto } from '../../components/PartPhoto'
import { IconCamera, IconPlace } from '../../components/icons'
import { easeOut } from '../../motion/variants'

const QUALITY: Record<string, { icon: string; label: string }> = {
  original: { icon: '★', label: 'Original' },
  copie: { icon: '☆', label: 'Copie' },
  any: { icon: '★☆', label: 'Les deux' },
}

export function RequestVisual({ request: r, partPhoto }: { request: PartRequest; partPhoto?: string | null }) {
  const model = useModel(r.modelId)
  const [zoom, setZoom] = useState(false)
  const q = r.quality ? QUALITY[r.quality] : null
  return (
    <>
      <div className="rv-photos">
        {r.photoUrl ? (
          <button type="button" className="rv-sent" aria-label="Photo" onClick={() => setZoom(true)}>
            <img src={r.photoUrl} alt="" loading="lazy" decoding="async" />
          </button>
        ) : (
          <span className="rv-sent is-empty" aria-hidden="true">
            <IconCamera size={30} />
          </span>
        )}
        <span className="rv-model">
          <ModelPhoto photo={model?.photo} camera={model?.camera} size={96} />
        </span>
        <span className="rv-part">
          <PartPhoto partId={r.partId} photo={partPhoto} size={56} />
        </span>
      </div>

      <div className="rv-info">
        <div className="rv-names">
          <b className="rv-model-name">{r.modelName}</b>
          <span className="rv-part-name">{PART_LABELS[r.partId] ?? r.partId}</span>
          {q && (
            <span className={`rv-quality is-${r.quality}`}>
              <span aria-hidden="true">{q.icon}</span> {q.label}
            </span>
          )}
        </div>
        <div className="rv-place" aria-label={`Place ${r.repairerPlace}`}>
          <IconPlace size={28} />
          <span className="rv-place-num">{r.repairerPlace}</span>
        </div>
      </div>

      {/* Portail : la carte est animée (transform), un position: fixed à l'intérieur serait calé sur elle. */}
      {createPortal(
        <AnimatePresence>
          {zoom && r.photoUrl && (
            <motion.button
              type="button"
              className="rv-zoom"
              aria-label="Fermer"
              onClick={() => setZoom(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: easeOut }}
            >
              <motion.img
                src={r.photoUrl}
                alt=""
                initial={{ scale: 0.9 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.9 }}
                transition={{ duration: 0.2, ease: easeOut }}
              />
            </motion.button>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
