import { IconUser } from './icons'

export function Avatar({ url, large = false }: { url?: string | null; large?: boolean }) {
  return <span className={`avatar${large ? ' is-large' : ''}`}>{url ? <img src={url} alt="" /> : <IconUser size={large ? 44 : 30} />}</span>
}
