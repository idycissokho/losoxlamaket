// Statuts d'une demande (CLAUDE.md §4) et règles de transition, partagés par les Functions.

export const REQUEST_STATUSES = [
  'envoyee',
  'offres_recues',
  'offre_acceptee',
  'course_ouverte',
  'course_prise',
  'piece_recuperee',
  'livree',
  'cloturee',
  'annulee',
  'expiree',
] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

/** Statuts où une demande peut encore expirer : aucune offre acceptée. */
export const EXPIRABLE: readonly RequestStatus[] = ['envoyee']

export function isExpired(status: string, createdAtMs: number, nowMs: number, expiryMinutes: number): boolean {
  return (EXPIRABLE as readonly string[]).includes(status) && nowMs - createdAtMs >= expiryMinutes * 60_000
}
