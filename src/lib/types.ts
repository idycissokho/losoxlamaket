// Types partagés (modèle de données : CLAUDE.md §10.2).

export type Role = 'repairer' | 'seller' | 'courier' | 'admin'

export interface CourierInfo {
  status: 'pending' | 'active' | 'suspended' | 'refused'
  sponsorPhone: string
  sponsorUid?: string
  available: boolean
  rating?: number
  ratingCount?: number
  deliveries?: number
  currentCourseId?: string
  verifiedBy?: string
}

export interface UserProfile {
  role: Role
  firstName: string
  lastName: string
  name: string
  phone: string
  /** Admin du tableau de bord : connecté par e-mail + mot de passe. */
  email?: string
  place: string
  aisle?: string
  market?: string
  photoUrl?: string
  hasVoiceName: boolean
  /** « En ligne » (boutiquier) : false = ne reçoit plus les alertes. Absent = en ligne. */
  online?: boolean
  /** Dernier signe de vie de l'appli ouverte (toutes les 90 s). */
  lastSeen?: { toMillis: () => number }
  brands?: string[]
  courier?: CourierInfo
  createdAt?: unknown
}
