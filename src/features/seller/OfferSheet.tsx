// Réponse « Disponible » : prix au grand pavé numérique (style Wave), qualité, réponse vocale.
import { useState } from 'react'
import { motion } from 'motion/react'
import { p } from '../../lib/phrases'
import type { Quality } from '../../lib/offers'
import type { Recording } from '../../lib/recorder'
import { AudioHint } from '../../components/AudioHint'
import { NumPad } from '../../components/NumPad'
import { VoiceNote } from '../../components/VoiceNote'
import { IconCheck, IconClose } from '../../components/icons'
import { spring } from '../../motion/variants'

interface Props {
  title: string
  initialPrice?: number | null
  initialQuality?: Quality | null
  onClose: () => void
  onSend: (o: { price: number; quality: Quality; voice: Recording | null }) => Promise<void>
}

export function OfferSheet({ title, initialPrice, initialQuality, onClose, onSend }: Props) {
  const [price, setPrice] = useState(initialPrice ? String(initialPrice) : '')
  const [quality, setQuality] = useState<Quality>(initialQuality ?? 'original')
  const [voice, setVoice] = useState<Recording | null>(null)
  const [sending, setSending] = useState(false)
  const value = Number(price) || 0

  const send = async () => {
    setSending(true)
    try {
      await onSend({ price: value, quality, voice })
    } finally {
      setSending(false)
    }
  }

  return (
    <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="sheet card offer-sheet"
        role="dialog"
        aria-label={title}
        initial={{ y: 120, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 120, opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="btn btn-icon sheet-close" aria-label="Fermer" onClick={onClose}>
          <IconClose />
        </button>
        <div className="step-head">
          <h2 className="title">{title}</h2>
          <AudioHint segments={[p('prix')]} />
        </div>
        <div className="price-display" aria-live="polite">
          <span className="price-value">{value ? value.toLocaleString('fr-FR') : '0'}</span>
          <span className="price-unit">F</span>
        </div>
        <div className="quality-toggle" role="radiogroup" aria-label="Qualité">
          {(['original', 'copie'] as const).map((q) => (
            <motion.button
              key={q}
              type="button"
              role="radio"
              aria-checked={quality === q}
              className={`quality-tile${quality === q ? ' is-selected' : ''}`}
              whileTap={{ scale: 0.94 }}
              transition={spring}
              onClick={() => setQuality(q)}
            >
              <span className="quality-icon" aria-hidden="true">
                {q === 'original' ? '★' : '☆'}
              </span>
              {q === 'original' ? 'Original' : 'Copie'}
            </motion.button>
          ))}
          <AudioHint segments={[p('qualite')]} auto={false} />
        </div>
        <NumPad value={price} onChange={(v) => setPrice(v.replace(/^0+/, ''))} maxLength={7} />
        <div className="offer-actions">
          <VoiceNote value={voice} onChange={setVoice} />
          <motion.button
            type="button"
            className="btn btn-primary offer-send"
            whileTap={{ scale: 0.95 }}
            transition={spring}
            disabled={!value || sending}
            onClick={send}
            aria-label="Envoyer"
          >
            {sending ? (
              <span className="dots">
                <span />
                <span />
                <span />
              </span>
            ) : (
              <IconCheck size={32} />
            )}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  )
}
