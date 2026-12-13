// Options globales : importé EN PREMIER dans index.ts (les imports ESM s'évaluent avant le corps du module).
import { setGlobalOptions } from 'firebase-functions/v2'

export const REGION = 'europe-west1'
setGlobalOptions({ region: REGION, maxInstances: 10 })
