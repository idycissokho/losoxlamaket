// Couleur, icône, mot et phrase wolof de chaque rôle (même code couleur qu'à l'inscription).
import type { Role } from '../lib/types'
import { p, type PhraseKey } from '../lib/phrases'
import { IconCourier, IconRepairer, IconSeller, IconUser } from './icons'

export const ROLE_META: Record<Role, { label: string; Icon: typeof IconUser; color: string; phrase: PhraseKey }> = {
  repairer: { label: 'Réparateur', Icon: IconRepairer, color: 'var(--move)', phrase: p('sui_repairer') },
  seller: { label: 'Boutiquier', Icon: IconSeller, color: 'var(--ok)', phrase: p('sui_seller') },
  courier: { label: 'Coursier', Icon: IconCourier, color: 'var(--wait)', phrase: p('sui_courier') },
  admin: { label: 'Admin', Icon: IconUser, color: 'var(--gold)', phrase: p('sui_admin') },
}
