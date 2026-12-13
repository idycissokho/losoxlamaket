// Règles métier des courses (CLAUDE.md §11), pures et testées.

/** Nombre de livraisons sous lequel un coursier est « nouveau ». */
export const NEW_COURIER_DELIVERIES = 5
export const MAX_CODE_ATTEMPTS = 5

/** Plafond d'argent pour les nouveaux coursiers (§11 : limiter le risque). */
export function canCarry(deliveries: number, amount: number, newCourierCap: number): boolean {
  return deliveries >= NEW_COURIER_DELIVERIES || amount <= newCourierCap
}

/** Moyenne glissante de la note du coursier. */
export function nextRating(avg: number | undefined, count: number | undefined, stars: number): { rating: number; ratingCount: number } {
  const n = count ?? 0
  const current = avg ?? 0
  const ratingCount = n + 1
  return { rating: Math.round(((current * n + stars) / ratingCount) * 100) / 100, ratingCount }
}

export function isValidStars(stars: unknown): stars is number {
  return Number.isInteger(stars) && (stars as number) >= 1 && (stars as number) <= 5
}
