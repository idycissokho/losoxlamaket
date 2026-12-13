// Tests des règles Firestore contre les émulateurs.
// Lancer : npm run test:rules  (démarre les émulateurs, exécute, arrête).
import { before, describe, it } from 'node:test'
import assert from 'node:assert/strict'

const PROJECT = 'demo-piecevite'
const AUTH = 'http://127.0.0.1:9099'
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`
const json = (r: Response) => r.json()
const S = (v: string) => ({ stringValue: v })

async function signIn(phone: string): Promise<{ uid: string; token: string }> {
  const post = (path: string, body: unknown) =>
    fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/${path}?key=test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json)
  const { sessionInfo } = await post('accounts:sendVerificationCode', { phoneNumber: phone, recaptchaToken: 'x' })
  const { verificationCodes } = await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/verificationCodes`).then(json)
  const { code } = verificationCodes.find((c: { sessionInfo: string }) => c.sessionInfo === sessionInfo)
  const res = await post('accounts:signInWithPhoneNumber', { sessionInfo, code })
  return { uid: res.localId, token: res.idToken }
}

describe('firestore.rules — users', () => {
  const phone = '+221770000001'
  let me: { uid: string; token: string }
  const put = (fields: Record<string, unknown>, uid = me.uid) =>
    fetch(`${FS}/users/${uid}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${me.token}` },
      body: JSON.stringify({ fields }),
    }).then((r) => r.status)
  const base = () => ({
    firstName: S('Awa'),
    lastName: S('Ndiaye'),
    name: S('Awa Ndiaye'),
    phone: S(phone),
    place: S('14'),
    hasVoiceName: { booleanValue: false },
  })

  before(async () => {
    me = await signIn(phone)
  })

  it('refuse le rôle admin', async () => assert.equal(await put({ ...base(), role: S('admin') }), 403))
  it('refuse un autre numéro que celui du compte', async () =>
    assert.equal(await put({ ...base(), role: S('seller'), phone: S('+221700000000') }), 403))
  it('refuse un coursier qui se déclare actif', async () => {
    const courier = { mapValue: { fields: { status: S('active'), available: { booleanValue: false }, sponsorPhone: S('+221770000002') } } }
    assert.equal(await put({ ...base(), role: S('courier'), courier }), 403)
  })
  it("refuse d'écrire le profil d'un autre", async () => assert.equal(await put({ ...base(), role: S('seller') }, 'someone-else'), 403))
  it('accepte un profil boutiquier valide', async () =>
    assert.equal(await put({ ...base(), role: S('seller'), brands: { arrayValue: { values: [S('apple')] } } }), 200))
  it('refuse de changer de rôle', async () => assert.equal(await put({ ...base(), role: S('repairer') }), 403))
})

describe('firestore.rules — catalogue', () => {
  it('lecture publique des marques', async () => assert.equal((await fetch(`${FS}/brands`)).status, 200))
  it('écriture refusée sans admin', async () => {
    const r = await fetch(`${FS}/brands/x`, { method: 'PATCH', body: JSON.stringify({ fields: { name: S('x') } }) })
    assert.equal(r.status, 403)
  })
})

describe('firestore.rules — données serveur', () => {
  it('journal des identifications illisible côté client', async () => assert.equal((await fetch(`${FS}/identifications`)).status, 403))
  it('compteurs de limite illisibles côté client', async () => assert.equal((await fetch(`${FS}/rateLimits`)).status, 403))
})
