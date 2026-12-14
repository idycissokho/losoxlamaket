// Annonce wolof d'une nouvelle demande : « Laaj bu bees : écran iPhone XR, bërëb ñett ñaar ».
import type { Segment } from '../../lib/audio'
import { PART_LABELS } from '../../lib/parts'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'

export function newRequestAnnouncement(r: PartRequest): Segment[] {
  return [p('nouvelle'), { tech: PART_LABELS[r.partId] ?? r.partId }, { tech: r.modelName }, p('bereb'), { digits: r.repairerPlace }]
}
