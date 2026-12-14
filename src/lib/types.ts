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
  place: string
  aisle?: string
  market?: string
  photoUrl?: string
  hasVoiceName: boolean
  /** « En ligne » (boutiquier) : false = ne reçoit plus les alertes. Absent = en ligne. */
  online?: boolean
  brands?: string[]
  courier?: CourierInfo
  createdAt?: unknown
}
