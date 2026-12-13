import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { amountToCollect, generateCode, hashCode, verifyCode } from './code.js'

describe('code de livraison', () => {
  it('génère toujours 4 chiffres', () => {
    for (let i = 0; i < 500; i++) assert.match(generateCode(), /^\d{4}$/)
  })
  it('vérifie le bon code et refuse les autres', () => {
    const h = hashCode('0427', 'course-1')
    assert.equal(verifyCode('0427', 'course-1', h), true)
    assert.equal(verifyCode('0428', 'course-1', h), false)
    assert.equal(verifyCode('0427', 'course-2', h), false)
    assert.equal(verifyCode('427', 'course-1', h), false)
    assert.equal(verifyCode('abcd', 'course-1', h), false)
  })
  it('additionne prix et frais', () => assert.equal(amountToCollect(15000, 500), 15500))
})
