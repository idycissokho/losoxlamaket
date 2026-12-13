// Cloud Functions PièceVite. Toute logique d'attribution, de code ou d'appel IA passe ici.
import './lib/options.js'

export { identifyPhone, confirmIdentification } from './identify/index.js'
export { onRequestCreated, expireRequests } from './requests/index.js'
export { onOfferCreated, acceptOffer } from './offers/index.js'
export { claimCourse, confirmPickup, deliverCourse, confirmPayment, rateCourier, setCourierStatus } from './courses/index.js'
export { pushNewRequest, pushOffer, pushOpenCourse, pushCourseStatus } from './notify/index.js'
export { pilotStats } from './admin/index.js'
