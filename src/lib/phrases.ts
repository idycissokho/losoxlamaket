// Phrases de l'application : clé → texte wolof (voix) + français (sous-titre).
// CLAUDE.md §6 bis : chaque clé doit avoir son enregistrement humain dans
// public/audio/wo/{clé}.webm (vérifié par `npm run check:voix`).
//
// ⚠️ Les textes wolof ci-dessous sont des BROUILLONS. Les faire valider par un
// locuteur du marché, puis passer `validated: true`, AVANT l'enregistrement.
// Ce fichier ne doit rien importer : il est lu tel quel par scripts/check-voix.ts.

export interface Phrase {
  wo: string
  fr: string
  validated: boolean
}

export const PHRASES = {
  // ── Annonces fixes (§6 bis) ──────────────────────────────────────────
  envoyee: { wo: 'Sa laaj bi yónnee nañu ko', fr: 'Demande envoyée', validated: false },
  nouvelle: { wo: 'Laaj bu bees', fr: 'Nouvelle demande', validated: false },
  bereb: { wo: 'bërëb', fr: 'place', validated: false },
  dispo: { wo: 'am na ko', fr: 'disponible', validated: false },
  indispo: { wo: 'amul ko', fr: 'pas en stock', validated: false },
  accepte: { wo: 'Nangu nga. Sa kood mooy', fr: 'Offre acceptée. Votre code', validated: false },
  prepare: { wo: 'Waajal pees bi', fr: 'Préparez la pièce', validated: false },
  livraison_choix: { wo: 'Yaa koy yóbbu walla coursier?', fr: 'Vous livrez ou un coursier ?', validated: false },
  boutiquier_livre: { wo: 'Boutiquier bi moo lay indil pees bi', fr: 'Le boutiquier apporte la pièce', validated: false },
  boutiquier_choisit: { wo: 'Boutiquier bi ngi tann ku koy yóbbu', fr: 'Le boutiquier organise la livraison', validated: false },
  pas_coursier: { wo: 'Amagul coursier, ñu ngi woowaat', fr: 'Pas encore de coursier, on relance', validated: false },
  course: { wo: 'Am na yóbbu bu bees', fr: 'Nouvelle course', validated: false },
  demci: { wo: 'Demal ci', fr: 'Allez chez', validated: false },
  yobbu: { wo: 'Yóbbu ko ci', fr: 'Apportez à', validated: false },
  vient: { wo: 'Ki koy yóbbu ngi ñëw', fr: 'Le coursier arrive', validated: false },
  codeok: { wo: 'Kood bi baax na. Jëlal', fr: 'Code bon. Encaissez', validated: false },
  codeko: { wo: 'Kood bi baaxul', fr: 'Code faux', validated: false },
  livree: { wo: 'Pees bi agsi na', fr: 'Pièce livrée', validated: false },
  recu: { wo: 'Xaalis bi agsi na', fr: 'Argent reçu', validated: false },
  regarde: { wo: 'Xoolal', fr: 'Regardez', validated: false },

  // ── Chiffres 0 à 9 (places et codes lus chiffre par chiffre) ─────────
  d0: { wo: 'tus', fr: 'zéro', validated: false },
  d1: { wo: 'benn', fr: 'un', validated: false },
  d2: { wo: 'ñaar', fr: 'deux', validated: false },
  d3: { wo: 'ñett', fr: 'trois', validated: false },
  d4: { wo: 'ñeent', fr: 'quatre', validated: false },
  d5: { wo: 'juróom', fr: 'cinq', validated: false },
  d6: { wo: 'juróom benn', fr: 'six', validated: false },
  d7: { wo: 'juróom ñaar', fr: 'sept', validated: false },
  d8: { wo: 'juróom ñett', fr: 'huit', validated: false },
  d9: { wo: 'juróom ñeent', fr: 'neuf', validated: false },

  // ── Guidage de l'inscription et de l'accueil ─────────────────────────
  bienvenue: { wo: 'Dalal ak jàmm ci PièceVite', fr: 'Bienvenue', validated: false },
  identifier: { wo: 'Jëlal nataalu telefon bi, ma wax la lan la', fr: 'Photographiez le téléphone', validated: false },
  numero: { wo: 'Bindal sa nimero telefon', fr: 'Votre numéro', validated: false },
  code_sms: { wo: 'Bindal kood bi ñu la yónnee ci SMS', fr: 'Code reçu par SMS', validated: false },
  code_sms_ko: { wo: 'Kood bi baaxul, jéemaatal', fr: 'Code faux, réessayez', validated: false },
  code_choisir: { wo: 'Tannal sa kood bu nëbbu, ñeenti chiffre', fr: 'Choisissez un code secret', validated: false },
  code_confirmer: { wo: 'Bindaatal sa kood', fr: 'Confirmez le code', validated: false },
  code_secret: { wo: 'Bindal sa kood bu nëbbu', fr: 'Votre code secret', validated: false },
  nom: { wo: 'Bindal sa tur', fr: 'Votre nom', validated: false },
  role: { wo: 'Tannal sa liggéey', fr: 'Votre métier', validated: false },
  // Rôle affiché à l'accueil et dans le profil (« Vous êtes réparateur »).
  sui_repairer: { wo: 'Yow, réparateur nga', fr: 'Vous êtes réparateur', validated: false },
  sui_seller: { wo: 'Yow, boutiquier nga', fr: 'Vous êtes boutiquier', validated: false },
  sui_courier: { wo: 'Yow, coursier nga', fr: 'Vous êtes coursier', validated: false },
  sui_admin: { wo: 'Yow, admin nga', fr: 'Vous êtes administrateur', validated: false },
  place: { wo: 'Bindal nimero sa bërëb', fr: 'Numéro de place', validated: false },
  marques: { wo: 'Tannal marque yi ngay jaay', fr: 'Marques vendues', validated: false },
  photo: { wo: 'Jëlal sa nataal', fr: 'Votre photo', validated: false },
  photo_coursier: { wo: 'Coursier bi, sa nataal war na', fr: 'Photo obligatoire', validated: false },
  parrain: { wo: 'Bindal nimero telefonu ki la xam', fr: 'Votre parrain', validated: false },
  enreg_nom: { wo: 'Wax sa tur ci kow', fr: 'Dites votre nom', validated: false },
  pare: { wo: 'Jërëjëf, pare nga', fr: "C'est prêt", validated: false },
  attente_admin: { wo: 'Xaaral ba admin bi nangu sa kont', fr: 'En attente de validation', validated: false },
  installer: { wo: 'Yokkal appli bi ci sa ekraa', fr: "Ajouter à l'écran d'accueil", validated: false },
  installer_iphone: {
    wo: 'Bësal Partager, bësal « Sur l’écran d’accueil »',
    fr: 'Partager, puis « Sur l’écran d’accueil »',
    validated: false,
  },
  alarme: { wo: 'Bësal fii ngir dégg alarm bi', fr: "Activer l'alarme", validated: false },
  demander: { wo: 'Laajal pees', fr: 'Demander une pièce', validated: false },
  bientot: { wo: 'Lii dina ñëw', fr: 'Bientôt', validated: false },
  deconnexion: { wo: 'Génn', fr: 'Se déconnecter', validated: false },
  erreur: { wo: 'Am na lu baaxul, jéemaatal', fr: 'Erreur, réessayez', validated: false },
  hors_ligne: { wo: 'Internet amul', fr: 'Pas de connexion', validated: false },

  // ── Identification par photo (§9) ─────────────────────────────────────
  conseil_photo: { wo: 'Jëlal ginnaaw telefon bi, ba kamera yi gënn', fr: 'Photographiez le dos ou l’avant', validated: false },
  analyse: { wo: 'Maa ngi xool, xaaral tuuti', fr: 'Analyse en cours', validated: false },
  resultat: { wo: 'Telefon bii, mu ngi mel ni', fr: 'Ce téléphone ressemble à', validated: false },
  pas_sur: { wo: 'Wóoluma ko bu baax. Tannal bu baax bi', fr: 'Pas sûr : choisissez le bon', validated: false },
  inconnu: { wo: 'Xamuma telefon bii. Jëlaatal nataal', fr: 'Inconnu : reprenez la photo', validated: false },
  confirme: { wo: 'Waaw, mooy bii', fr: "C'est celui-ci", validated: false },
  reprendre: { wo: 'Jëlaatal nataal', fr: 'Reprendre la photo', validated: false },
  trop_essais: { wo: 'Bari na lool. Jéemaatal ci kanam', fr: 'Trop d’essais, réessayez plus tard', validated: false },

  // ── Demande réparateur (phase 3) ─────────────────────────────────────
  choisir_marque: { wo: 'Tannal marque bi', fr: 'Choisissez la marque', validated: false },
  choisir_modele: { wo: 'Tannal telefon bi', fr: 'Choisissez le modèle', validated: false },
  choisir_piece: { wo: 'Tannal pees bi', fr: 'Choisissez la pièce', validated: false },
  ajouter_infos: { wo: 'Mën nga yokk nataal walla kàddu', fr: 'Photo ou note vocale', validated: false },
  envoyer: { wo: 'Bësal fii ngir yónnee', fr: 'Envoyer', validated: false },
  note_vocale: { wo: 'Bësal, wax, bësaatal', fr: 'Note vocale', validated: false },
  mes_demandes: { wo: 'Sa laaj yi', fr: 'Mes demandes', validated: false },
  annulee: { wo: 'Laaj bi dindi nañu ko', fr: 'Demande annulée', validated: false },
  expiree: { wo: 'Kenn tontuwul sa laaj', fr: 'Aucune réponse', validated: false },
  offres: { wo: 'Am na ñu tontu sa laaj', fr: 'Offres reçues', validated: false },
  annuler: { wo: 'Dindi laaj bi', fr: 'Annuler', validated: false },

  // ── Boutiquier et offres (phase 4) ───────────────────────────────────
  prix: { wo: 'Bindal njëg ji', fr: 'Votre prix', validated: false },
  qualite: { wo: 'Original walla copie?', fr: 'Original ou copie', validated: false },
  offre_envoyee: { wo: 'Sa tontu yónnee nañu ko', fr: 'Réponse envoyée', validated: false },
  choisir_offre: { wo: 'Tannal ki nga bëgg', fr: 'Choisissez une offre', validated: false },

  // ── Coursiers (phase 5) ──────────────────────────────────────────────
  prendre: { wo: 'Jël ko', fr: 'Prendre', validated: false },
  deja_prise: { wo: 'Keneen jël na ko', fr: 'Déjà prise', validated: false },
  plafond: { wo: 'Xaalis bi dafa bari ci yaw léegi', fr: 'Montant trop élevé', validated: false },
  remis: { wo: 'Jox naa ko pees bi', fr: 'Pièce remise', validated: false },
  saisir_code: { wo: 'Laajal kood bi, bindal ko', fr: 'Saisissez le code', validated: false },
  noter: { wo: 'Joxal ay biddiw', fr: 'Notez le coursier', validated: false },
  jour: { wo: 'Li nga def tey', fr: "Aujourd'hui", validated: false },
  disponible: { wo: 'Maa ngi fi', fr: 'Disponible', validated: false },
  en_ligne: { wo: 'Yaa ngi ci ligne', fr: 'En ligne', validated: false },
  pas_en_ligne: { wo: 'Génn nga ci ligne', fr: 'Hors ligne', validated: false },
  aucun_boutiquier: { wo: 'Amul boutiquier bu ci ligne', fr: 'Aucun boutiquier en ligne', validated: false },
  aucun_reparateur: { wo: 'Amul réparateur bu ci ligne', fr: 'Aucun réparateur en ligne', validated: false },
  demander_a: { wo: 'Kan nga koy laaj ?', fr: 'Demander à qui ?', validated: false },
  nom_piece: { wo: 'Bindal turu pees bi', fr: 'Écrivez le nom de la pièce', validated: false },
  aucun_coursier: { wo: 'Amul coursier bu ci ligne, yaa koy yóbbu', fr: 'Aucun coursier actif, livrez vous-même', validated: false },
  // Brouillons à faire valider par un locuteur du marché (§6 bis).
  abandonner: { wo: 'Bàyyi ko, keneen jël ko', fr: 'Laisser la course à un autre', validated: false },
  coursier_parti: { wo: 'Coursier bi bàyyi na ko, ñu ngi seet keneen', fr: 'Le coursier a laissé, on cherche un autre', validated: false },
  notif_ok: { wo: 'Notifications yi dox nañu', fr: 'Notifications activées', validated: false },
  reglages: { wo: 'Jagal yi', fr: 'Réglages', validated: false },
  notif_bloquees: { wo: 'Notifications yi tëj nañu, ubbil leen ci réglages telefon bi', fr: 'Notifications bloquées', validated: false },
  paye_mobile_bientot: { wo: 'Wave ak Orange Money dinañu ñëw ci kanam', fr: 'Wave et Orange Money bientôt', validated: false },
  accueil: { wo: 'Kër gi', fr: 'Accueil', validated: false },
  profil_tab: { wo: 'Sa kont', fr: 'Profil', validated: false },
  en_cours: { wo: 'Li ngi dox', fr: 'En cours', validated: false },
  recent: { wo: 'Li mujj', fr: 'Récent', validated: false },
  tout_voir: { wo: 'Xool lépp', fr: 'Tout voir', validated: false },
  ventes_jour: { wo: 'Li nga jaay tey', fr: 'Ventes du jour', validated: false },
  gains_jour: { wo: 'Li nga am tey', fr: 'Gains du jour', validated: false },
  depense_jour: { wo: 'Li nga fey tey', fr: "Payé aujourd'hui", validated: false },
  demandes_recues: { wo: 'Laaj yi agsi', fr: 'Demandes reçues', validated: false },
  courses_dispo: { wo: 'Yóbbu yi am', fr: 'Courses disponibles', validated: false },
  aujourdhui: { wo: 'Tey', fr: "Aujourd'hui", validated: false },
  hier: { wo: 'Démb', fr: 'Hier', validated: false },
  historique: { wo: 'Li jàll', fr: 'Historique', validated: false },
  suivi: { wo: 'Fi mu tollu', fr: 'Suivi', validated: false },
  coursier_indispo: {
    wo: 'Amul coursier bu jël yóbbu bi. Yaa koy yóbbu walla nu woowaat',
    fr: 'Aucun coursier disponible',
    validated: false,
  },
  avec_coursier: { wo: 'ak coursier', fr: 'avec coursier', validated: false },
  livre_lui_meme: { wo: 'moom ci boppam moo koy indi', fr: 'il apporte lui-même', validated: false },
  valider: { wo: 'Nangu', fr: 'Valider', validated: false },
  notifications: { wo: 'Bësal fii ngir xam lu xew, sa appli tëj', fr: 'Activer les notifications', validated: false },
} as const satisfies Record<string, Phrase>

export type PhraseKey = keyof typeof PHRASES

/**
 * Référence une phrase. Toujours passer par `p('clé')` avec une chaîne
 * littérale : c'est ce que `npm run check:voix` recherche dans le code.
 */
export function p<K extends PhraseKey>(key: K): K {
  return key
}

/** Clés des chiffres, pour lire « 32 » → d3, d2. */
export const DIGIT_KEYS = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'] as const
