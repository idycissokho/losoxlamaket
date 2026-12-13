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

// ── Demandes ─────────────────────────────────────────────────────────────
type Fields = Record<string, unknown>
const DOC_ROOT = `projects/${PROJECT}/databases/(default)/documents`

async function profile(phone: string, role: string, extra: Fields = {}) {
  const u = await signIn(phone)
  const fields = { role: S(role), firstName: S('T'), lastName: S('T'), name: S('T'), phone: S(phone), place: S('21'), ...extra }
  const status = await fetch(`${FS}/users/${u.uid}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` },
    body: JSON.stringify({ fields }),
  }).then((r) => r.status)
  assert.equal(status, 200, `profil ${role}`)
  return u
}

/** Écrit avec createdAt/updatedAt = heure serveur (équivalent de serverTimestamp()). */
function commit(token: string, path: string, fields: Fields, opts: { exists?: boolean; mask?: string[] } = {}) {
  const write: Record<string, unknown> = {
    update: { name: `${DOC_ROOT}/${path}`, fields },
    updateTransforms: [
      ...(opts.mask ? [] : [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]),
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
  }
  if (opts.mask) write.updateMask = { fieldPaths: opts.mask }
  if (opts.exists !== undefined) write.currentDocument = { exists: opts.exists }
  return fetch(`${FS.replace('/documents', '/documents:commit')}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ writes: [write] }),
  }).then((r) => r.status)
}

const getDoc = (token: string, path: string) =>
  fetch(`${FS}/${path}`, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.status)

describe('firestore.rules — requests', () => {
  let repairer: { uid: string; token: string }
  let appleSeller: { uid: string; token: string }
  let samsungSeller: { uid: string; token: string }
  const reqId = `r${Date.now()}`
  const request = () => ({
    repairerUid: S(repairer.uid),
    repairerName: S('T'),
    repairerPlace: S('21'),
    brandId: S('apple'),
    modelId: S('apple-iphone-xr'),
    modelName: S('iPhone XR'),
    partId: S('screen'),
    photoUrl: { nullValue: null },
    voiceNoteUrl: { nullValue: null },
    status: S('envoyee'),
  })

  before(async () => {
    // Le catalogue (pièce « screen ») est requis : seed via l'API admin de l'émulateur.
    await fetch(`${FS}/parts/screen`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: { name: S('Écran'), order: { integerValue: 0 } } }),
    })
    repairer = await profile('+221770000010', 'repairer')
    appleSeller = await profile('+221770000011', 'seller', { brands: { arrayValue: { values: [S('apple')] } } })
    samsungSeller = await profile('+221770000012', 'seller', { brands: { arrayValue: { values: [S('samsung')] } } })
  })

  it('le réparateur crée une demande valide', async () =>
    assert.equal(await commit(repairer.token, `requests/${reqId}`, request(), { exists: false }), 200))
  it('refuse une demande créée par un boutiquier', async () =>
    assert.equal(
      await commit(appleSeller.token, `requests/x${reqId}`, { ...request(), repairerUid: S(appleSeller.uid) }, { exists: false }),
      403,
    ))
  it('refuse une place qui n’est pas celle du profil', async () =>
    assert.equal(await commit(repairer.token, `requests/y${reqId}`, { ...request(), repairerPlace: S('99') }, { exists: false }), 403))
  it('refuse un statut initial autre que « envoyee »', async () =>
    assert.equal(await commit(repairer.token, `requests/z${reqId}`, { ...request(), status: S('livree') }, { exists: false }), 403))
  it('le boutiquier de la marque lit la demande', async () => assert.equal(await getDoc(appleSeller.token, `requests/${reqId}`), 200))
  it('un boutiquier d’une autre marque ne la lit pas', async () =>
    assert.equal(await getDoc(samsungSeller.token, `requests/${reqId}`), 403))
  it('le réparateur ne peut pas se déclarer livré', async () =>
    assert.equal(await commit(repairer.token, `requests/${reqId}`, { status: S('livree') }, { mask: ['status'] }), 403))
  it('le réparateur annule sa demande', async () =>
    assert.equal(await commit(repairer.token, `requests/${reqId}`, { status: S('annulee') }, { mask: ['status'] }), 200))
})
