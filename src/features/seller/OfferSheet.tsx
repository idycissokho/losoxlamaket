// Réponse « Disponible » : prix au grand pavé numérique (style Wave), qualité, réponse vocale.
import { useState } from 'react'
import { motion } from 'motion/react'
import { p } from '../../lib/phrases'
import type { Delivery, Quality } from '../../lib/offers'
import { useCourseFee } from '../../lib/appConfig'
import { OnlineCount } from '../../components/OnlineCount'
import type { Recording } from '../../lib/recorder'
import { AudioHint } from '../../components/AudioHint'
import { NumPad } from '../../components/NumPad'
import { VoiceNote } from '../../components/VoiceNote'
import { IconCheck, IconClose, IconCourier, IconSeller } from '../../components/icons'
import { spring } from '../../motion/variants'

interface Props {
  title: string
  initialPrice?: number | null
  initialQuality?: Quality | null
  initialDelivery?: Delivery | null
  onClose: () => void
  onSend: (o: { price: number; quality: Quality; delivery: Delivery; voice: Recording | null }) => Promise<void>
}

export function OfferSheet({ title, initialPrice, initialQuality, initialDelivery, onClose, onSend }: Props) {
  const [price, setPrice] = useState(initialPrice ? String(initialPrice) : '')
  const [quality, setQuality] = useState<Quality>(initialQuality ?? 'original')
  // Obligatoire : qui apporte la pièce (pas de choix par défaut, le bouton Envoyer attend).
  const [delivery, setDelivery] = useState<Delivery | null>(initialDelivery ?? null)
  const fee = useCourseFee()
  const [voice, setVoice] = useState<Recording | null>(null)
  const [sending, setSending] = useState(false)
  const value = Number(price) || 0

  const send = async () => {
    setSending(true)
    try {
      if (!delivery) return
      await onSend({ price: value, quality, delivery, voice })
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
        <div className={`delivery-pick${delivery ? '' : ' is-missing'}`} role="radiogroup" aria-label="Qui livre">
          {(['seller', 'courier'] as const).map((d) => (
            <motion.button
              key={d}
              type="button"
              role="radio"
              aria-checked={delivery === d}
              className={`delivery-tile${delivery === d ? ' is-selected' : ''}`}
              whileTap={{ scale: 0.94 }}
              transition={spring}
              onClick={() => setDelivery(d)}
            >
              {d === 'seller' ? <IconSeller size={34} /> : <IconCourier size={34} />}
              <span className="delivery-label">{d === 'seller' ? 'Je livre' : 'Coursier'}</span>
              {/* Ce que le réparateur paiera : 8 000 si j'apporte, 8 200 avec un coursier. */}
              <span className="delivery-total">{(value + (d === 'courier' ? fee : 0)).toLocaleString('fr-FR')} F</span>
            </motion.button>
          ))}
          <AudioHint segments={[p('livraison_choix')]} auto={false} />
        </div>
        {delivery === 'courier' && <OnlineCount role="courier" />}
        <NumPad value={price} onChange={(v) => setPrice(v.replace(/^0+/, ''))} maxLength={7} />
        <div className="offer-actions">
          <VoiceNote value={voice} onChange={setVoice} />
          <motion.button
            type="button"
            className="btn btn-primary offer-send"
            whileTap={{ scale: 0.95 }}
            transition={spring}
            disabled={!value || !delivery || sending}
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
              <>
                <IconCheck size={28} /> Envoyer
              </>
            )}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  )
}
