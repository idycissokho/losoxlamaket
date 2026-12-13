import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { computeStats } from './stats.js'

const NOW = Date.UTC(2026, 11, 13, 12)
const H = 3_600_000
const M = 60_000

describe('computeStats', () => {
  const s = computeStats(
    [
      { createdAt: NOW - H, firstOfferAt: NOW - H + 2 * M, status: 'cloturee' },
      { createdAt: NOW - 2 * H, firstOfferAt: NOW - 2 * H + 6 * M, status: 'course_prise' },
      { createdAt: NOW - 26 * H, firstOfferAt: null, status: 'expiree' },
      { createdAt: NOW - 30 * 24 * H, firstOfferAt: null, status: 'expiree' },
    ],
    [
      { createdAt: NOW - H, deliveredAt: NOW - H + 10 * M, courierUid: 'c1', courierName: 'Modou', fee: 500, status: 'cloturee' },
      { createdAt: NOW - 3 * H, deliveredAt: NOW - 3 * H + 20 * M, courierUid: 'c1', courierName: 'Modou', fee: 500, status: 'livree' },
      { createdAt: NOW - H, deliveredAt: null, courierUid: 'c2', courierName: 'Awa', fee: 500, status: 'prise' },
    ],
    7,
    NOW,
  )
  it('compte les demandes par jour sur la fenêtre', () => {
    assert.equal(s.days.length, 7)
    assert.equal(s.days.at(-1)!.requests, 2)
    assert.equal(s.days.at(-2)!.requests, 1)
  })
  it('délais en minutes (médiane, moyenne)', () => {
    assert.deepEqual(s.requestToOffer, { median: 4, mean: 4 })
    assert.deepEqual(s.acceptToDelivery, { median: 15, mean: 15 })
  })
  it('taux sans offre sur les demandes fermées', () => assert.equal(s.noOfferRate, 50))
  it('courses et revenus par coursier livré', () =>
    assert.deepEqual(s.couriers, [{ uid: 'c1', name: 'Modou', deliveries: 2, earned: 1000 }]))
})
