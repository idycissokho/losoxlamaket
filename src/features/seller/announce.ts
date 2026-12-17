// Annonce wolof d'une nouvelle demande : « Laaj bu bees : écran iPhone XR, bërëb ñett ñaar ».
import type { Segment } from '../../lib/audio'
import { partLabel } from '../../lib/parts'
import { p } from '../../lib/phrases'
import type { PartRequest } from '../../lib/requests'

export function newRequestAnnouncement(r: PartRequest): Segment[] {
  return [p('nouvelle'), { tech: partLabel(r.partId, r.partName) }, { tech: r.modelName }, p('bereb'), { digits: r.repairerPlace }]
}
