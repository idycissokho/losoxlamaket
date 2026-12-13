// Code de livraison à 4 chiffres (CLAUDE.md §10.3) : généré et vérifié côté serveur, stocké haché.
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

export function generateCode(): string {
  return String(randomInt(0, 10_000)).padStart(4, '0')
}

export function hashCode(code: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${code}`).digest('hex')
}

export function verifyCode(code: string, salt: string, expectedHash: string): boolean {
  if (!/^\d{4}$/.test(code)) return false
  const a = Buffer.from(hashCode(code, salt), 'hex')
  const b = Buffer.from(expectedHash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Frais de course + prix de la pièce = montant à encaisser à la livraison (§11). */
export function amountToCollect(piecePrice: number, fee: number): number {
  return Math.round(piecePrice) + Math.round(fee)
}
