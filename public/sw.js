// Service worker PièceVite : coquille de l'appli + enregistrements wolof en cache
// pour fonctionner avec une connexion faible (CLAUDE.md §6 bis).
const VERSION = 'pv-v1'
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
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(SHELL).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
  }
})
