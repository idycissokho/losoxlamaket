// Explosion de confettis or (code bon, §7.3 bis) : transform + opacity uniquement, ≈ 0,9 s.
import { useMemo } from 'react'
import { motion, useReducedMotion } from 'motion/react'

const COLORS = ['var(--gold)', 'var(--gold-light)', 'var(--gold-deep)', 'var(--ok)']

export function Confetti({ count = 26 }: { count?: number }) {
  const reduce = useReducedMotion()
  // Trajectoires déterministes (pas d'aléatoire au rendu) : répartition en éventail.
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2
        const dist = 90 + ((i * 37) % 70)
        return {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 40,
          r: (i * 47) % 360,
          c: COLORS[i % COLORS.length],
          s: 6 + (i % 3) * 3,
        }
      }),
    [count],
  )
  if (reduce) return null
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <motion.span
          key={i}
          style={{ background: p.c, width: p.s, height: p.s * 1.6 }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.6 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 60], rotate: p.r, opacity: [1, 1, 0], scale: 1 }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      ))}
    </div>
  )
}
