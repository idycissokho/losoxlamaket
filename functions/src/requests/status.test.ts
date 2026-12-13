import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isExpired } from './status.js'

describe('isExpired', () => {
  const t0 = Date.UTC(2026, 0, 1, 10, 0)
  it('expire une demande sans offre après le délai', () => assert.equal(isExpired('envoyee', t0, t0 + 20 * 60_000, 20), true))
  it("n'expire pas avant le délai", () => assert.equal(isExpired('envoyee', t0, t0 + 19 * 60_000, 20), false))
  it("n'expire pas une demande qui a reçu des offres", () => assert.equal(isExpired('offres_recues', t0, t0 + 99 * 60_000, 20), false))
  it("n'expire pas une demande annulée", () => assert.equal(isExpired('annulee', t0, t0 + 99 * 60_000, 20), false))
})
