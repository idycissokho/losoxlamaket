// Notification du téléphone quand l'appli est ouverte mais cachée (autre appli, écran verrouillé) :
// le son de la page peut être coupé par le téléphone, la notification passe quand même.
// Même tag que le push du serveur (backend/app/logic/messages.py) : l'une remplace l'autre, pas de doublon.

/** Vibrations par événement, comme VIBRATE côté serveur. */
export const VIBRATE = {
  newRequest: [200, 100, 200, 100, 200],
  offer: [120, 60, 120],
  course: [300, 120, 300],
  courierUnavailable: [400, 150, 400, 150, 400],
  deliverNow: [300, 120, 300],
  status: [120, 60, 120],
} as const

export function notifyLocal(n: { title: string; body: string; tag: string; url: string; vibrate?: readonly number[] }): void {
  if (!document.hidden) return
  // Le push du serveur arrive déjà (texte français détaillé, même tag) : pas de notification locale en double.
  if (localStorage.getItem('pv.push') === '1') return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker.ready
    .then((reg) =>
      reg.showNotification(n.title, {
        body: n.body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: n.tag,
        data: { url: n.url },
        // Propriétés non typées par TypeScript mais lues par Chrome Android.
        ...({ renotify: true, vibrate: [...(n.vibrate ?? VIBRATE.status)] } as object),
      }),
    )
    .catch((e) => console.warn('[notify]', e))
}
