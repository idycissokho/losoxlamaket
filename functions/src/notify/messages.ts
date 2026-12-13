// Contenu des notifications push (CLAUDE.md §10.4). Le titre est court et s'appuie sur des emoji
// pour rester compréhensible sans lire ; l'annonce wolof est jouée à l'ouverture de l'appli.

export type PushKind = 'newRequest' | 'offer' | 'noStock' | 'course' | 'courierComing' | 'piecePicked' | 'delivered' | 'paid'

export interface PushMessage {
  kind: PushKind
  title: string
  body: string
  url: string
  /** Remplace la notification précédente du même sujet (pas d'empilement). */
  tag: string
}

const PART: Record<string, string> = {
  screen: 'Écran',
  battery: 'Batterie',
  charging_port: 'Charge',
  microphone: 'Micro',
  speaker: 'Haut-parleur',
  front_camera: 'Caméra avant',
  back_camera: 'Caméra arrière',
  flex: 'Nappe',
  back_glass: 'Vitre arrière',
  button: 'Bouton',
}
const part = (id: string) => PART[id] ?? id
const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} F`

export function buildMessage(kind: PushKind, d: Record<string, string | number | undefined>): PushMessage {
  const requestUrl = `/demandes/${d.requestId}`
  switch (kind) {
    case 'newRequest':
      return {
        kind,
        title: `🔔 ${part(String(d.partId))} · ${d.modelName}`,
        body: `📍 Place ${d.place}`,
        url: '/',
        tag: `req-${d.requestId}`,
      }
    case 'offer':
      return {
        kind,
        title: `✅ ${d.sellerName} : ${money(Number(d.price))}`,
        body: `📍 Place ${d.place}`,
        url: requestUrl,
        tag: `offer-${d.requestId}`,
      }
    case 'noStock':
      return { kind, title: `❌ ${d.sellerName}`, body: 'Pas en stock', url: requestUrl, tag: `offer-${d.requestId}` }
    case 'course':
      return { kind, title: `🏃 Course +${money(Number(d.fee))}`, body: `📍 Place ${d.place}`, url: '/', tag: `course-${d.courseId}` }
    case 'courierComing':
      return { kind, title: `🏃 ${d.courierName}`, body: `📍 → Place ${d.place}`, url: String(d.url ?? '/'), tag: `course-${d.courseId}` }
    case 'piecePicked':
      return { kind, title: `📦 ${d.modelName}`, body: `🏃 → Place ${d.place}`, url: requestUrl, tag: `course-${d.courseId}` }
    case 'delivered':
      return { kind, title: `✅ ${d.modelName}`, body: money(Number(d.amount)), url: String(d.url ?? '/'), tag: `course-${d.courseId}` }
    case 'paid':
      return { kind, title: '💰 OK', body: money(Number(d.amount)), url: '/', tag: `course-${d.courseId}` }
  }
}
