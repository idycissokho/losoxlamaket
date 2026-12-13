// Cloud Functions PièceVite. Toute logique d'attribution, de code ou d'appel IA passe ici.
import { setGlobalOptions } from 'firebase-functions/v2'

setGlobalOptions({ region: 'europe-west1' })

export { identifyPhone, confirmIdentification } from './identify/index.js'
