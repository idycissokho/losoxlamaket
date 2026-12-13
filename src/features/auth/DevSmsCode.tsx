// Développement seulement : l'émulateur Auth n'envoie pas de SMS.
// On lit le code qu'il a généré et on l'affiche, avec un bouton pour le remplir.
import { useEffect, useState } from 'react'
import { app } from '../../lib/firebase'

export function DevSmsCode({ phone, onUse }: { phone: string; onUse: (code: string) => void }) {
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    const url = `http://${location.hostname}:9099/emulator/v1/projects/${app.options.projectId}/verificationCodes`
    fetch(url, { signal: ac.signal })
      .then((r) => r.json() as Promise<{ verificationCodes?: { phoneNumber: string; code: string }[] }>)
      .then((d) => {
        const mine = (d.verificationCodes ?? []).filter((c) => c.phoneNumber === `+221${phone}`)
        setCode(mine.at(-1)?.code ?? null)
      })
      .catch(() => {})
    return () => ac.abort()
  }, [phone])
  if (!code) return null
  return (
    <button type="button" className="btn dev-sms-code" onClick={() => onUse(code)}>
      Test : {code}
    </button>
  )
}
