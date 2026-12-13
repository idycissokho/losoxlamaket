import type { CatalogModel } from './normalize.js'

export function buildPrompt(models: CatalogModel[], partIds: string[]): string {
  const list = models.map((m) => `${m.id} | ${m.name} (${m.brandId}${m.releaseYear ? `, ${m.releaseYear}` : ''})`).join('\n')
  return `Tu es un expert en réparation de téléphones dans un marché de Dakar.
On te montre la photo d'un téléphone (souvent le dos). Identifie la marque et le modèle.

Règles :
- Choisis UNIQUEMENT des identifiants de la liste ci-dessous (colonne de gauche).
- Donne 1 à 3 candidats, du plus probable au moins probable, avec une confiance entre 0 et 1.
- Certains modèles se ressemblent beaucoup (iPhone XR / 11, Galaxy A) : si tu hésites, baisse la confiance et propose les deux.
- Si ce n'est pas un téléphone ou si tu ne reconnais aucun modèle de la liste, renvoie une liste vide.
- "part" : la pièce visiblement abîmée parmi [${partIds.join(', ')}], ou null si rien n'est visible.
- "clues" : 2 à 4 indices visibles très courts, en français (ex. « bloc caméra carré à 2 objectifs », « encoche large »).

Modèles du catalogue :
${list}`
}

export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    candidates: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        properties: { modelId: { type: 'string' }, confidence: { type: 'number' } },
        required: ['modelId', 'confidence'],
      },
    },
    part: { type: ['string', 'null'] },
    clues: { type: 'array', items: { type: 'string' }, maxItems: 4 },
  },
  required: ['candidates', 'part', 'clues'],
} as const
