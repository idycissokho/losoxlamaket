// Variantes Motion partagées (CLAUDE.md §7.3 bis).
// Micro-interactions ≤ 250 ms, écrans 300–450 ms, transform + opacity uniquement.
import type { Transition, Variants } from 'motion/react'

export const easeOut = [0.22, 1, 0.36, 1] as const

export const spring: Transition = { type: 'spring', stiffness: 520, damping: 30, mass: 0.8 }

/** Changement d'écran : glissement court + fondu. */
export const screen: Variants = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.38, ease: easeOut } },
  exit: { opacity: 0, x: -24, transition: { duration: 0.3, ease: easeOut } },
}

/** Conteneur en cascade : 30 ms entre éléments. */
export const cascade: Variants = {
  initial: {},
  animate: { transition: { staggerChildren: 0.03, delayChildren: 0.05 } },
}

/** Tuile du cercle : arrive en tournant légèrement depuis le centre. */
export const ringTile: Variants = {
  initial: { opacity: 0, scale: 0.4, rotate: -25 },
  animate: { opacity: 1, scale: 1, rotate: 0, transition: { duration: 0.24, ease: easeOut } },
}

/** Élément de liste. */
export const listItem: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.22, ease: easeOut } },
  exit: { opacity: 0, x: -40, transition: { duration: 0.2 } },
}

/** Toucher : léger enfoncement puis ressort. */
export const press = { whileTap: { scale: 0.94 }, transition: spring }
