// Montant à encaisser + saisie du code de livraison à 4 chiffres (§11). Partagé par le coursier
// et par le boutiquier qui livre lui-même : la vérification du code se fait côté serveur.
import { useState } from 'react'
import { motion } from 'motion/react'
import { announce } from '../lib/audio'
import { deliverCourse } from '../lib/courses'
import { p } from '../lib/phrases'
import { AudioHint } from './AudioHint'
import { NumPad } from './NumPad'

const CODE_LEN = 4

export function CodeEntry({ courseId, amount, onDelivered }: { courseId: string; amount: number; onDelivered: (amount: number) => void }) {
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(0)
  const [busy, setBusy] = useState(false)

  const submit = async (value: string) => {
    setBusy(true)
    try {
      const res = await deliverCourse({ courseId, code: value })
      if (res.ok) {
        void announce([p('codeok'), { amount: res.amountToCollect }], { alarm: 'delivered' })
        onDelivered(res.amountToCollect)
      } else {
        setWrong((n) => n + 1)
        setCode('')
        void announce([p('codeko')], { alarm: 'error' })
      }
    } catch (e) {
      console.error('[course] livraison', e)
      setCode('')
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const onCode = (v: string) => {
    setCode(v)
    if (v.length === CODE_LEN) void submit(v)
  }

  return (
    <div className="collect">
      <div className="card collect-amount">
        <span className="label">Encaisser</span>
        <div className="amount">
          {amount.toLocaleString('fr-FR')} <small>F</small>
        </div>
      </div>
      <div className="step-head">
        <h2 className="title">Code</h2>
        <AudioHint segments={[p('saisir_code')]} />
      </div>
      <div key={wrong} className={`delivery-code${wrong ? ' shake' : ''}`}>
        {Array.from({ length: CODE_LEN }, (_, i) => (
          <motion.span
            key={i}
            className={`delivery-digit${wrong ? ' is-wrong' : ''}`}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.08, duration: 0.2 }}
          >
            {code[i] ?? ''}
          </motion.span>
        ))}
      </div>
      <NumPad value={code} onChange={onCode} maxLength={CODE_LEN} />
      {busy && (
        <div className="dots">
          <span />
          <span />
          <span />
        </div>
      )}
    </div>
  )
}
