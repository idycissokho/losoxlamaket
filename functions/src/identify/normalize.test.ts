import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeResult, parseImage, type CatalogModel } from './normalize.js'

const models = new Map<string, CatalogModel>(
  [
    { id: 'apple-iphone-xr', brandId: 'apple', name: 'iPhone XR', releaseYear: 2018, commonParts: ['screen', 'battery'], camera: 'single' },
    { id: 'apple-iphone-11', brandId: 'apple', name: 'iPhone 11', releaseYear: 2019, commonParts: [], camera: null },
    { id: 'samsung-galaxy-a12', brandId: 'samsung', name: 'Galaxy A12', releaseYear: 2020, commonParts: [], camera: null },
    { id: 'tecno-spark-10', brandId: 'tecno', name: 'Spark 10', releaseYear: 2023, commonParts: [], camera: null },
  ].map((m) => [m.id, m]),
)
const parts = new Set(['screen', 'battery', 'charging_port', 'back_glass'])

describe('normalizeResult', () => {
  it('garde les candidats du catalogue, triés, au plus 3', () => {
    const r = normalizeResult(
      {
        candidates: [
          { modelId: 'apple-iphone-11', confidence: 0.3 },
          { modelId: 'invented-phone', confidence: 0.9 },
          { modelId: 'apple-iphone-xr', confidence: 0.6 },
          { modelId: 'samsung-galaxy-a12', confidence: 0.05 },
          { modelId: 'tecno-spark-10', confidence: 0.04 },
        ],
        part: 'back_glass',
        clues: ['Un seul objectif', '  '],
      },
      models,
      parts,
    )
    assert.deepEqual(
      r.candidates.map((c) => c.modelId),
      ['apple-iphone-xr', 'apple-iphone-11', 'samsung-galaxy-a12'],
    )
    assert.equal(r.candidates[0].name, 'iPhone XR')
    assert.equal(r.part, 'back_glass')
    assert.deepEqual(r.clues, ['Un seul objectif'])
    assert.deepEqual(r.commonParts, ['screen', 'battery'])
    assert.equal(r.unknown, false)
  })

  it('borne la confiance entre 0 et 1 et dédoublonne', () => {
    const r = normalizeResult(
      {
        candidates: [
          { modelId: 'apple-iphone-xr', confidence: 7 },
          { modelId: 'apple-iphone-xr', confidence: 0.2 },
          { modelId: 'apple-iphone-11', confidence: -1 },
        ],
      },
      models,
      parts,
    )
    assert.deepEqual(
      r.candidates.map((c) => [c.modelId, c.confidence]),
      [
        ['apple-iphone-xr', 1],
        ['apple-iphone-11', 0],
      ],
    )
  })

  it('réponse vide ou invalide → inconnu, pièces par défaut', () => {
    const r = normalizeResult('pas du json', models, parts)
    assert.equal(r.unknown, true)
    assert.equal(r.part, null)
    assert.deepEqual(r.commonParts, ['screen', 'battery', 'charging_port'])
  })

  it('ignore une pièce hors catalogue', () => {
    assert.equal(normalizeResult({ part: 'flux_capacitor' }, models, parts).part, null)
  })
})

describe('parseImage', () => {
  const b64 = 'A'.repeat(200)
  it('accepte du base64 avec ou sans préfixe', () => {
    assert.deepEqual(parseImage({ image: b64 }), { data: b64, mimeType: 'image/jpeg' })
    assert.equal(parseImage({ image: `data:image/png;base64,${b64}`, mimeType: 'image/png' })?.data, b64)
  })
  it('refuse les entrées invalides ou trop lourdes', () => {
    assert.equal(parseImage({}), null)
    assert.equal(parseImage({ image: 'abc' }), null)
    assert.equal(parseImage({ image: 'A'.repeat(500_000) }), null)
    assert.equal(parseImage({ image: '<script>'.repeat(50) }), null)
  })
})
