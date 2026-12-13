// Code de livraison : 4 cases blanches bordées d'or qui apparaissent une par une (§7.3 bis).
import { motion } from 'motion/react'

export function DeliveryCode({ code }: { code: string }) {
  return (
    <div className="delivery-code" aria-label={`Code ${code.split('').join(' ')}`}>
      {code.split('').map((d, i) => (
        <motion.span
          key={i}
          className="delivery-digit"
          initial={{ opacity: 0, y: 16, scale: 0.7 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.12 * i, type: 'spring', stiffness: 480, damping: 24 }}
        >
          {d}
        </motion.span>
      ))}
    </div>
  )
}
