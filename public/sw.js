// Service worker PièceVite : coquille de l'appli + enregistrements wolof en cache
// pour fonctionner avec une connexion faible (CLAUDE.md §6 bis).
const VERSION = 'pv-v4'
const SHELL = `${VERSION}-shell`
const AUDIO = `${VERSION}-audio`

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return // Firebase, etc. : pas d'interception

  // Audio wolof et ressources versionnées : cache d'abord.
  if (url.pathname.startsWith('/audio/') || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    const cacheName = url.pathname.startsWith('/audio/') ? AUDIO : SHELL
    e.respondWith(
      caches.open(cacheName).then(async (c) => {
        const hit = await c.match(req)
        if (hit) return hit
        const res = await fetch(req)
        if (res.ok) c.put(req, res.clone())
        return res
      }),
    )
    return
  }

  // Pages : réseau d'abord, cache si hors ligne.
  // cache: 'no-cache' : toujours redemander au serveur (sinon le cache du navigateur garde l'ancienne
  // version jusqu'à 1 h et une nouvelle version n'arrive pas chez tout le monde).
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone()
          caches.open(SHELL).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
  }
})

// ── Notifications push (FCM, messages « data ») ─────────────────────────
self.addEventListener('push', (e) => {
  if (!e.data) return
  let payload = {}
  try {
    const json = e.data.json()
    payload = json.data ?? json
  } catch {
    return
  }
  const vibrate = (() => {
    try {
      return JSON.parse(payload.vibrate || '[200,100,200]')
    } catch {
      return [200, 100, 200]
    }
  })()
  // Ce qui demande d'agir tout de suite reste à l'écran jusqu'au toucher (le téléphone sonne avec le son
  // des notifications ; le web ne permet pas de choisir un son personnalisé).
  const urgent = ['newRequest', 'course', 'chooseDelivery', 'deliverNow', 'courierUnavailable', 'noCourier', 'offer'].includes(payload.kind)
  e.waitUntil(
    self.registration.showNotification(payload.title || 'PièceVite', {
      body: payload.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag,
      renotify: true,
      requireInteraction: urgent,
      silent: false,
      vibrate,
      data: { url: payload.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => w.url.startsWith(self.location.origin))
      if (win) return win.focus().then((w) => w.navigate(url))
      return self.clients.openWindow(url)
    }),
  )
})
