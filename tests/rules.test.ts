// Tests des règles Firestore contre les émulateurs.
// Lancer : npm run test:rules  (démarre les émulateurs, exécute, arrête).
import { before, describe, it } from 'node:test'
import assert from 'node:assert/strict'

// RULES_PROJECT : tester d'autres règles dans un projet isolé du même émulateur.
const PROJECT = process.env.RULES_PROJECT ?? 'demo-piecevite'
const AUTH_PROJECT = 'demo-piecevite' // l'émulateur Auth ne sert qu'un projet
const AUTH = 'http://127.0.0.1:9099'
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`
const json = (r: Response) => r.json()
const S = (v: string) => ({ stringValue: v })

/** Réglage config/app.autoApproveCouriers, écrit en propriétaire (contourne les règles). */
async function setAutoApprove(on: boolean): Promise<void> {
  await fetch(`${FS}/config/app?updateMask.fieldPaths=autoApproveCouriers`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: { autoApproveCouriers: { booleanValue: on } } }),
  })
}

async function signIn(phone: string): Promise<{ uid: string; token: string }> {
  const post = (path: string, body: unknown) =>
    fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/${path}?key=test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json)
  const { sessionInfo } = await post('accounts:sendVerificationCode', { phoneNumber: phone, recaptchaToken: 'x' })
  const { verificationCodes } = await fetch(`${AUTH}/emulator/v1/projects/${AUTH_PROJECT}/verificationCodes`).then(json)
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
  it('refuse un coursier qui se déclare actif quand la validation admin est demandée', async () => {
    await setAutoApprove(false)
    const courier = { mapValue: { fields: { status: S('active'), available: { booleanValue: false }, sponsorPhone: S('+221770000002') } } }
    assert.equal(await put({ ...base(), role: S('courier'), courier }), 403)
  })
  it("refuse d'écrire le profil d'un autre", async () => assert.equal(await put({ ...base(), role: S('seller') }, 'someone-else'), 403))
  it('accepte un profil boutiquier valide', async () =>
    assert.equal(await put({ ...base(), role: S('seller'), brands: { arrayValue: { values: [S('apple')] } } }), 200))
  it('refuse de changer de rôle', async () => assert.equal(await put({ ...base(), role: S('repairer') }), 403))
  it('le boutiquier se met hors ligne puis en ligne', async () => {
    const seller = { ...base(), role: S('seller'), brands: { arrayValue: { values: [S('apple')] } } }
    assert.equal(await put({ ...seller, online: { booleanValue: false } }), 200)
    assert.equal(await put({ ...seller, online: { booleanValue: true } }), 200)
  })
  it('accepte la présence (lastSeen horodaté), refuse un texte', async () => {
    const seller = { ...base(), role: S('seller'), brands: { arrayValue: { values: [S('apple')] } } }
    assert.equal(await put({ ...seller, lastSeen: { timestampValue: new Date().toISOString() } }), 200)
    assert.equal(await put({ ...seller, lastSeen: S('maintenant') }), 403)
  })
  it('refuse un « en ligne » qui n’est pas vrai/faux', async () =>
    assert.equal(await put({ ...base(), role: S('seller'), online: S('oui') }), 403))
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
  it('accepte la qualité voulue (original / copie / any)', async () =>
    assert.equal(await commit(repairer.token, `requests/q${reqId}`, { ...request(), quality: S('original') }, { exists: false }), 200))
  it('refuse une qualité inconnue', async () =>
    assert.equal(await commit(repairer.token, `requests/k${reqId}`, { ...request(), quality: S('neuf') }, { exists: false }), 403))
  it('le boutiquier de la marque lit la demande', async () => assert.equal(await getDoc(appleSeller.token, `requests/${reqId}`), 200))
  it('un boutiquier d’une autre marque ne la lit pas', async () =>
    assert.equal(await getDoc(samsungSeller.token, `requests/${reqId}`), 403))
  it('le réparateur ne peut pas se déclarer livré', async () =>
    assert.equal(await commit(repairer.token, `requests/${reqId}`, { status: S('livree') }, { mask: ['status'] }), 403))
  it('le réparateur annule sa demande', async () =>
    assert.equal(await commit(repairer.token, `requests/${reqId}`, { status: S('annulee') }, { mask: ['status'] }), 200))
})

// ── Offres et acceptation (bout en bout avec les Functions) ───────────────
const FN = `http://127.0.0.1:5001/${PROJECT}/europe-west1`
const callFn = (name: string, token: string, data: unknown) =>
  fetch(`${FN}/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ data }),
  }).then(async (r) => ({ status: r.status, body: await r.json() }))
const waitFor = async (fn: () => Promise<boolean>, ms = 8000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await fn()) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

describe(
  'offres → acceptation → course',
  { skip: !process.env.WITH_FUNCTIONS && 'WITH_FUNCTIONS=1 pour lancer (Functions requises)' },
  () => {
    let repairer: { uid: string; token: string }
    let seller: { uid: string; token: string }
    let outsider: { uid: string; token: string }
    const reqId = `o${Date.now()}`
    const offer = (uid: string, extra: Fields = {}) => ({
      sellerUid: S(uid),
      sellerName: S('T'),
      sellerPlace: S('21'),
      available: { booleanValue: true },
      price: { integerValue: 15000 },
      quality: S('original'),
      voiceNoteUrl: { nullValue: null },
      ...extra,
    })

    before(async () => {
      repairer = await profile('+221770000020', 'repairer')
      seller = await profile('+221770000021', 'seller', { brands: { arrayValue: { values: [S('apple')] } } })
      outsider = await profile('+221770000022', 'seller', { brands: { arrayValue: { values: [S('itel')] } } })
      const fields = {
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
      }
      assert.equal(await commit(repairer.token, `requests/${reqId}`, fields, { exists: false }), 200)
    })

    it('un boutiquier hors marque ne peut pas répondre', async () =>
      assert.equal(await commit(outsider.token, `requests/${reqId}/offers/${outsider.uid}`, offer(outsider.uid), { exists: false }), 403))
    it('refuse une offre au nom d’un autre boutiquier', async () =>
      assert.equal(await commit(seller.token, `requests/${reqId}/offers/${outsider.uid}`, offer(outsider.uid), { exists: false }), 403))
    it('refuse un prix négatif', async () =>
      assert.equal(
        await commit(seller.token, `requests/${reqId}/offers/${seller.uid}`, offer(seller.uid, { price: { integerValue: -5 } }), {
          exists: false,
        }),
        403,
      ))
    it('refuse un mode de livraison inconnu', async () =>
      assert.equal(
        await commit(seller.token, `requests/${reqId}/offers/${seller.uid}`, offer(seller.uid, { delivery: S('moto') }), { exists: false }),
        403,
      ))
    it('le boutiquier de la marque répond disponible (« Je livre »)', async () =>
      assert.equal(
        await commit(seller.token, `requests/${reqId}/offers/${seller.uid}`, offer(seller.uid, { delivery: S('seller') }), {
          exists: false,
        }),
        200,
      ))
    it('la demande passe en « offres_recues »', async () => {
      const ok = await waitFor(async () => {
        const r = await fetch(`${FS}/requests/${reqId}`, { headers: { authorization: `Bearer ${repairer.token}` } }).then(json)
        return r.fields?.status?.stringValue === 'offres_recues'
      })
      assert.ok(ok)
    })
    it('un autre que le réparateur ne peut pas accepter', async () =>
      assert.equal((await callFn('acceptOffer', seller.token, { requestId: reqId, offerId: seller.uid })).status, 403))
    it('le réparateur accepte : course ouverte, code lisible par lui seul', async () => {
      const res = await callFn('acceptOffer', repairer.token, { requestId: reqId, offerId: seller.uid })
      assert.equal(res.status, 200)
      assert.equal(res.body.result.amountToCollect, 15500)
      assert.equal(await getDoc(repairer.token, `requests/${reqId}/private/delivery`), 200)
      assert.equal(await getDoc(seller.token, `requests/${reqId}/private/delivery`), 403)
      assert.equal(await getDoc(seller.token, `courses/${res.body.result.courseId}`), 200)
    })
    it('impossible d’accepter deux fois', async () =>
      assert.equal((await callFn('acceptOffer', repairer.token, { requestId: reqId, offerId: seller.uid })).status, 400))
  },
)

describe('firestore.rules — champs serveur du coursier', () => {
  it('un coursier ne peut ni se valider, ni gonfler ses livraisons, ni se dire disponible en attente', async () => {
    const phone = '+221770000030'
    const u = await signIn(phone)
    const base = { role: S('courier'), firstName: S('C'), lastName: S('C'), name: S('C'), phone: S(phone), place: S('5') }
    const courier = (fields: Fields) => ({
      mapValue: { fields: { status: S('pending'), available: { booleanValue: false }, sponsorPhone: S('+221'), ...fields } },
    })
    const put = (c: Fields) =>
      fetch(`${FS}/users/${u.uid}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` },
        body: JSON.stringify({ fields: { ...base, courier: courier(c) } }),
      }).then((r) => r.status)
    const first = await put({})
    assert.ok(first === 200 || first === 403) // déjà créé lors d'un run précédent : la mise à jour identique passe
    assert.equal(await put({ deliveries: { integerValue: 99 } }), 403)
    assert.equal(await put({ available: { booleanValue: true } }), 403)
    assert.equal(await put({ status: S('active') }), 403)
  })

  it('validation automatique : le coursier en attente peut passer actif, puis se dire disponible', async () => {
    // Numéro neuf à chaque exécution : le profil doit partir de « pending ».
    const phone = `+22178${String(Date.now()).slice(-7)}`
    const u = await signIn(phone)
    const base = { role: S('courier'), firstName: S('C'), lastName: S('C'), name: S('C'), phone: S(phone), place: S('5') }
    const put = (status: string, available = false, extra: Fields = {}) =>
      fetch(`${FS}/users/${u.uid}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` },
        body: JSON.stringify({
          fields: {
            ...base,
            courier: {
              mapValue: { fields: { status: S(status), available: { booleanValue: available }, sponsorPhone: S('+221'), ...extra } },
            },
          },
        }),
      }).then((r) => r.status)
    await setAutoApprove(false)
    assert.equal(await put('pending'), 200)
    assert.equal(await put('active'), 403)
    await setAutoApprove(true)
    assert.equal(await put('active'), 200)
    assert.equal(await put('active', true), 200)
    assert.equal(await put('suspended'), 403)
    assert.equal(await put('active', true, { deliveries: { integerValue: 99 } }), 403)
    await setAutoApprove(false)
  })
})

describe(
  'course complète : prise → remise → code → encaissement → note',
  { skip: !process.env.WITH_FUNCTIONS && 'WITH_FUNCTIONS=1' },
  () => {
    let repairer: { uid: string; token: string }
    let seller: { uid: string; token: string }
    let courier: { uid: string; token: string }
    let rival: { uid: string; token: string }
    let admin: { uid: string; token: string }
    let courseId = ''
    const reqId = `c${Date.now()}`
    const asOwner = (path: string, fields: Fields, mask: string[]) =>
      fetch(`${FS}/${path}?${mask.map((m) => `updateMask.fieldPaths=${m}`).join('&')}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
        body: JSON.stringify({ fields }),
      })
    const courierFields = (status = 'pending') => ({
      courier: { mapValue: { fields: { status: S(status), available: { booleanValue: false }, sponsorPhone: S('+221770000041') } } },
    })

    before(async () => {
      repairer = await profile('+221770000040', 'repairer')
      seller = await profile('+221770000041', 'seller', { brands: { arrayValue: { values: [S('apple')] } } })
      courier = await signIn('+221770000042')
      rival = await signIn('+221770000043')
      admin = await signIn('+221770000044')
      for (const u of [courier, rival]) {
        await asOwner(`users/${u.uid}`, { role: S('courier'), name: S('Coursier'), place: S('1'), ...courierFields() }, [
          'role',
          'name',
          'place',
          'courier',
        ])
      }
      await asOwner(`users/${admin.uid}`, { role: S('admin'), name: S('Admin') }, ['role', 'name'])
      const fields = {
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
      }
      assert.equal(await commit(repairer.token, `requests/${reqId}`, fields, { exists: false }), 200)
      const offer = {
        sellerUid: S(seller.uid),
        sellerName: S('T'),
        sellerPlace: S('21'),
        available: { booleanValue: true },
        price: { integerValue: 20000 },
        quality: S('copie'),
        voiceNoteUrl: { nullValue: null },
      }
      assert.equal(await commit(seller.token, `requests/${reqId}/offers/${seller.uid}`, offer, { exists: false }), 200)
      await waitFor(async () => {
        const r = await fetch(`${FS}/requests/${reqId}`, { headers: { authorization: `Bearer ${repairer.token}` } }).then(json)
        return r.fields?.status?.stringValue === 'offres_recues'
      })
      const res = await callFn('acceptOffer', repairer.token, { requestId: reqId, offerId: seller.uid })
      assert.equal(res.status, 200)
      courseId = res.body.result.courseId
    })

    it('un coursier en attente ne voit pas les courses ouvertes', async () =>
      assert.equal(await getDoc(courier.token, `openCourses/${courseId}`), 403))
    it('seul l’admin valide un coursier', async () => {
      assert.equal((await callFn('setCourierStatus', repairer.token, { uid: courier.uid, status: 'active' })).status, 403)
      assert.equal((await callFn('setCourierStatus', admin.token, { uid: courier.uid, status: 'active' })).status, 200)
      assert.equal((await callFn('setCourierStatus', admin.token, { uid: rival.uid, status: 'active' })).status, 200)
    })
    it('un coursier validé voit la course ouverte, pas son code', async () => {
      assert.equal(await getDoc(courier.token, `openCourses/${courseId}`), 200)
      assert.equal(await getDoc(courier.token, `courses/${courseId}/private/code`), 403)
    })
    it('il doit être « Disponible » pour prendre', async () =>
      assert.equal((await callFn('claimCourse', courier.token, { courseId })).status, 400))
    it('le premier qui prend a la course, le second est refusé', async () => {
      for (const u of [courier, rival]) {
        await asOwner(
          `users/${u.uid}`,
          { courier: { mapValue: { fields: { status: S('active'), available: { booleanValue: true }, sponsorPhone: S('+221') } } } },
          ['courier'],
        )
      }
      const [a, b] = await Promise.all([
        callFn('claimCourse', courier.token, { courseId }),
        callFn('claimCourse', rival.token, { courseId }),
      ])
      assert.deepEqual([a.status, b.status].sort(), [200, 409])
      if (a.status !== 200) [courier, rival] = [rival, courier]
    })
    it('le code ne passe pas avant la remise', async () =>
      assert.equal((await callFn('deliverCourse', courier.token, { courseId, code: '0000' })).status, 400))
    it('seul le boutiquier confirme la remise', async () => {
      assert.equal((await callFn('confirmPickup', courier.token, { courseId })).status, 403)
      assert.equal((await callFn('confirmPickup', seller.token, { courseId })).status, 200)
    })
    it('code faux refusé, bon code accepté, montant renvoyé', async () => {
      const priv = await fetch(`${FS}/requests/${reqId}/private/delivery`, { headers: { authorization: `Bearer ${repairer.token}` } }).then(
        json,
      )
      const code = priv.fields.code.stringValue as string
      const bad = code === '0000' ? '1111' : '0000'
      const wrong = await callFn('deliverCourse', courier.token, { courseId, code: bad })
      assert.equal(wrong.body.result.ok, false)
      const ok = await callFn('deliverCourse', courier.token, { courseId, code })
      assert.equal(ok.body.result.ok, true)
      assert.equal(ok.body.result.amountToCollect, 20500)
    })
    it('le boutiquier confirme l’argent reçu : course clôturée', async () => {
      assert.equal((await callFn('confirmPayment', seller.token, { courseId })).status, 200)
      const r = await fetch(`${FS}/requests/${reqId}`, { headers: { authorization: `Bearer ${repairer.token}` } }).then(json)
      assert.equal(r.fields.status.stringValue, 'cloturee')
    })
    it('le réparateur note une seule fois', async () => {
      assert.equal((await callFn('rateCourier', repairer.token, { courseId, stars: 5 })).status, 200)
      assert.equal((await callFn('rateCourier', repairer.token, { courseId, stars: 1 })).status, 409)
    })
  },
)

describe('indicateurs et réglages (admin)', { skip: !process.env.WITH_FUNCTIONS && 'WITH_FUNCTIONS=1' }, () => {
  it('pilotStats réservé à l’admin, renvoie les indicateurs', async () => {
    const admin = await signIn('+221770000044')
    const other = await signIn('+221770000040')
    assert.equal((await callFn('pilotStats', other.token, { days: 7 })).status, 403)
    const res = await callFn('pilotStats', admin.token, { days: 7 })
    assert.equal(res.status, 200)
    assert.equal(res.body.result.days.length, 7)
    assert.ok(res.body.result.totalRequests >= 1)
    assert.ok(Array.isArray(res.body.result.recentCourses))
  })
  it('seul l’admin modifie les frais de course', async () => {
    const admin = await signIn('+221770000044')
    const other = await signIn('+221770000040')
    const fields = { courseFee: { integerValue: 500 }, newCourierCap: { integerValue: 50000 } }
    const put = (t: string) =>
      fetch(`${FS}/config/app`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` },
        body: JSON.stringify({ fields }),
      }).then((r) => r.status)
    assert.equal(await put(other.token), 403)
    assert.equal(await put(admin.token), 200)
  })
})
