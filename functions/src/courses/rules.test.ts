import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { canCarry, isValidStars, nextRating } from './rules.js'

describe('canCarry', () => {
  it('un nouveau coursier est plafonné', () => {
    assert.equal(canCarry(0, 30_000, 50_000), true)
    assert.equal(canCarry(0, 80_000, 50_000), false)
  })
  it('un coursier confirmé ne l’est plus', () => assert.equal(canCarry(5, 200_000, 50_000), true))
})

describe('nextRating', () => {
  it('première note', () => assert.deepEqual(nextRating(undefined, undefined, 4), { rating: 4, ratingCount: 1 }))
  it('moyenne glissante', () => assert.deepEqual(nextRating(4, 1, 5), { rating: 4.5, ratingCount: 2 }))
})

describe('isValidStars', () => {
  it('1 à 5 entiers seulement', () => {
    assert.equal(isValidStars(1), true)
    assert.equal(isValidStars(5), true)
    assert.equal(isValidStars(0), false)
    assert.equal(isValidStars(3.5), false)
    assert.equal(isValidStars('5'), false)
  })
})
