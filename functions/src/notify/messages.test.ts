import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildMessage } from './messages.js'

describe('buildMessage', () => {
  it('nouvelle demande : pièce, modèle, place', () => {
    const m = buildMessage('newRequest', { requestId: 'r1', partId: 'screen', modelName: 'iPhone XR', place: '14' })
    assert.equal(m.title, '🔔 Écran · iPhone XR')
    assert.equal(m.body, '📍 Place 14')
    assert.equal(m.tag, 'req-r1')
  })
  it('offre : prix formaté, lien vers la demande', () => {
    const m = buildMessage('offer', { requestId: 'r1', sellerName: 'Boutique Fall', price: 15000, place: '32' })
    assert.match(m.title, /Boutique Fall : 15\s000 F/)
    assert.equal(m.url, '/demandes/r1')
  })
  it('course : frais et place de retrait', () => {
    const m = buildMessage('course', { courseId: 'c1', fee: 500, place: '32' })
    assert.equal(m.title, '🏃 Course +500 F')
    assert.equal(m.tag, 'course-c1')
  })
})
