# CLAUDE.md — PièceVite

> Cahier des charges et consignes de travail pour Claude Code.
> Nom de travail : **PièceVite** (provisoire).
> Langue de l'interface : français + wolof (audio). Langue du code : anglais (noms de variables, commits), commentaires en français acceptés.

---

## 1. Contexte et problème

Dans les marchés de téléphonie (Sénégal), les réparateurs et les vendeurs de pièces détachées ont chacun une **place** rangée côte à côte.

- Quand un client apporte un téléphone (ex. iPhone XR, écran cassé), le réparateur doit aller acheter la pièce chez un boutiquier.
- S'il n'a pas d'apprenti, il ne peut pas quitter sa place : le client attend, le téléphone est ouvert, la boutique est sans surveillance.
- Le boutiquier est souvent **seul** lui aussi : il ne peut pas non plus se déplacer pour livrer.

Résultat : temps perdu, clients perdus, ventes perdues.

Le porteur du projet a travaillé 3 ans dans ce marché : le problème est observé sur le terrain, pas supposé.

## 2. Objectifs

1. **Faire circuler la pièce sans que le réparateur ni le boutiquier quittent leur place.**
2. **Créer de l'emploi** pour les jeunes du marché, qui deviennent **coursiers** identifiés et payés à la course.
3. Être **utilisable par des personnes qui ne lisent pas le français**, voire qui ne lisent pas du tout.

## 3. Acteurs

| Acteur | Appareil | Rôle |
|---|---|---|
| Réparateur | Téléphone (Android surtout) | Demande une pièce, choisit une offre, reçoit la pièce |
| Boutiquier | Téléphone ou ordinateur (tableau de bord) | Reçoit les demandes en temps réel, répond disponible/prix ou pas en stock, remet la pièce au coursier |
| Coursier | Téléphone | Reçoit les courses, récupère la pièce chez le boutiquier, la livre au réparateur |
| Administrateur | Ordinateur | Valide les coursiers, gère le catalogue, suit l'activité (au départ : le porteur du projet) |
| Visiteur / client | Téléphone | Sans compte : prend une photo d'un téléphone pour savoir quelle marque et quel modèle c'est |

## 4. Parcours principal (bout en bout)

```
Réparateur            Boutiquiers              Coursiers                Réparateur
   │ 1. Demande          │                         │                        │
   │  (marque, modèle,   │                         │                        │
   │   pièce, photo,     │                         │                        │
   │   note vocale)      │                         │                        │
   ├────────────────────►│ 2. Alerte sonore        │                        │
   │                     │    temps réel           │                        │
   │◄────────────────────┤ 3. Offres : prix /      │                        │
   │                     │    pas en stock         │                        │
   │ 4. Choisit une offre│                         │                        │
   ├─────────────────────┼────────────────────────►│ 5. Course proposée     │
   │                     │                         │    (alerte sonore)     │
   │                     │◄────────────────────────┤ 6. Prend la course,    │
   │                     │  7. Remet la pièce      │    va chez boutiquier  │
   │                     │                         ├───────────────────────►│ 8. Livre, saisit
   │                     │                         │                        │    le code à 4 chiffres
   │                     │                         │                        │ 9. Course clôturée, note
```

### Statuts d'une demande

`envoyee` → `offres_recues` → `offre_acceptee` → `course_ouverte` → `course_prise` → `piece_recuperee` → `livree` → `cloturee`
Statuts de sortie : `annulee` (par le réparateur), `expiree` (aucune offre après **3 min**, `REQUEST_EXPIRY_MINUTES` ; l'appli du réparateur appelle `checkRequest` à 3 min pour ne pas attendre la tâche planifiée).

Chaque statut a **une couleur + une icône + un son** (voir §7).

## 5. Fonctionnalités

### 5.1 MVP (pilote sur une allée)

**Inscription et connexion (comme WhatsApp)**
- [ ] **Première ouverture** *(décision du porteur, déc. 2026 : pas de SMS pour le moment)* : écran d'accueil animé → numéro de téléphone (indicatif +221 prérempli, grand pavé numérique) → **choisir un code secret à 4 chiffres → le confirmer** → rôle (3 grandes icônes) → profil. Les fois suivantes : numéro → code. Le pavé du code a ses **chiffres mélangés** à chaque affichage (un voisin ne devine pas le code). Code faux : message « Code faux. N essai(s) » ; 5 faux d'affilée → numéro bloqué 15 min. Code oublié : l'admin l'efface (fiche de l'utilisateur, « Effacer le code ») et l'utilisateur en choisit un nouveau. Le serveur garde le code haché (PBKDF2 salé, `pins/{uid}`, illisible par les clients) : `phoneStatus`, `pinRegister`, `pinLogin`, `adminResetPin` (`backend/app/routes/pin_login.py`).
- [ ] **Profil, une seule fois** : prénom, nom, photo (facultative pour réparateur et boutiquier, obligatoire pour coursier), rôle (3 grandes icônes), numéro de place, et pour le boutiquier les marques vendues (logos-silhouettes à cocher).
- [ ] **Enregistrement du nom à voix haute** (2 s) pendant l'inscription : il sert dans les annonces en wolof (§6 bis).
- [ ] Chaque étape est guidée par une phrase audio en wolof.
- [ ] **Plus de bouton haut-parleur** *(décision du porteur, déc. 2026)* : les ronds « son » (consigne wolof à réécouter) sont retirés de tous les écrans ; `AudioHint` ne dessine plus rien mais reste en place pour la version avec les vraies voix. Les annonces automatiques (alarme + phrase) continuent ; les notes vocales gardent un bouton lecture ▶.
- [ ] **Rôle toujours visible** : bandeau « Réparateur / Boutiquier / Coursier » (couleur + icône + nom + place + voix wolof) en haut de chaque accueil, roue « Réglages » de l'en-tête bordée de la couleur du rôle (plus de rond du profil : le profil est en haut des réglages), fiche de profil structurée (une ligne par information). Couleurs : réparateur `--move`, boutiquier `--ok`, coursier `--wait`.
- [ ] **Session gardée sur le téléphone** : on ne redemande le numéro **qu'après une déconnexion** (bouton « Se déconnecter » dans le profil) ou un changement de téléphone.
- [ ] Pas d'e-mail ni de SMS pour les utilisateurs du marché : numéro + code secret à 4 chiffres.
- [ ] ~~Phase de test : code 123456 pour tous~~ : **remplacé par le code secret** *(déc. 2026)* ; `testLogin` et `TEST_LOGIN_CODE` sont supprimés. Le retour au vrai SMS reste possible plus tard.
- [ ] **Tout effacer** *(décision du porteur, déc. 2026)* : tableau de bord → Réglages → « Tout effacer » (taper EFFACER) : supprime tous les utilisateurs (comptes de connexion compris) et leurs données (demandes, offres, courses, notes, journal, photos) ; garde les admins, le catalogue, les réglages (`adminWipe`).
- [ ] **Pas de bulle d'erreur** *(décision du porteur, déc. 2026)* : une action qui échoue fait un bip d'erreur et le bouton redevient utilisable ; seuls les écrans de connexion affichent un message (code faux, bloqué, pas de connexion).

**Installer l'appli sur le téléphone (PWA)**
- [ ] Bouton bien visible **« Ajouter à l'écran d'accueil »** (icône téléphone + flèche), sur l'accueil et dans le profil.
- [ ] Android / Chrome : intercepter l'événement `beforeinstallprompt`, l'enregistrer, et l'afficher au clic sur le bouton.
- [ ] iPhone / Safari (pas d'installation automatique) : afficher une petite animation qui montre où toucher (Partager → « Sur l'écran d'accueil »), avec la consigne en wolof.
- [ ] Cacher le bouton quand l'appli est déjà installée (`display-mode: standalone`).
- [ ] `manifest.webmanifest` : nom, icônes 192/512 px or et blanc, `display: standalone`, `theme_color` or, `background_color` blanc, écran de démarrage blanc avec le logo.

**Identifier un téléphone par photo (fonction phare, visible dès l'écran d'accueil)**
- [ ] Gros bouton appareil photo sur l'accueil, accessible **même sans compte** (client, visiteur).
- [ ] Une photo (dos de préférence) → l'agent IA répond en quelques secondes : marque, modèle probable, 2 autres possibilités, année de sortie, indices visibles (bloc caméra, forme), pièces fréquemment remplacées pour ce modèle.
- [ ] **Comme la recherche Google par image** *(décision du porteur, déc. 2026)* : dès la photo, un seul écran donne tout (photo prise ➜ photo du modèle, marque, nom en gros, « Sorti en », « Sûr / Probable / Pas sûr » avec %, pièce abîmée, « Ou peut-être » à toucher, pièces souvent changées, ce que l'IA a vu) ; réparateur : « Commander une pièce ». Un téléphone hors catalogue est quand même nommé (« Pas encore dans le catalogue »). IA gratuite : Gemini (offre gratuite), le serveur passe au modèle suivant si l'un est surchargé.
- [ ] **2 photos par jour** *(décision du porteur, déc. 2026)* : par compte, ou par téléphone sans compte (plafond large par IP), remis à zéro à minuit ; seule une analyse réussie compte ; « Encore N photo(s) aujourd'hui » affiché, puis écran « Revenez demain » + « Chercher par nom ». Admins illimités. Réglable sur Render : `IDENTIFY_PER_DAY`.
- [ ] Affichage visuel : silhouette du modèle + nom en gros + barre de confiance ; lecture audio du résultat.
- [ ] Pour un réparateur connecté : bouton « Demander une pièce pour ce modèle » qui pré-remplit la demande.
- [ ] Voir §9 pour l'implémentation.

**Réparateur**
- [ ] Demande guidée en étapes : Photo (identification auto) ou Marque → Modèle → Pièce → (note vocale) → Envoyer
- [ ] Photo depuis l'appareil photo ou la galerie (compressée avant envoi, ≤ 150 Ko)
- [ ] Note vocale (≤ 30 s) au lieu de texte
- [ ] Voir les offres reçues (boutique, prix, qualité) et en choisir une d'un toucher
- [ ] **Deux boutons de paiement sous chaque offre** *(décision du porteur, déc. 2026, à la place de « OK · total »)* : à gauche « Wave / Orange Money » (dessiné seulement : une feuille montre Wave et Orange Money « Bientôt » et propose de payer à la livraison), à droite « À la livraison + total », qui accepte l'offre. Le vrai paiement mobile reste en v2.
- [ ] Suivre la course (coursier assigné, sa photo, son nom)
- [ ] Afficher le **code de livraison à 4 chiffres** à donner au coursier
- [ ] Noter le coursier (1 à 5 étoiles, en icônes)
- [ ] Historique de ses demandes

- [ ] **Demander aux réparateurs** *(décision du porteur, déc. 2026)* : au récapitulatif, deux grandes tuiles « 🏪 Boutiquiers » (par défaut) **ou** « 🔧 Réparateurs » (jamais les deux), avec combien sont en ligne. Demande aux réparateurs : tous les réparateurs en ligne la reçoivent (toutes marques, sauf le demandeur) avec la même alarme, notification et carte que le boutiquier (section « Un réparateur cherche » de l'accueil), et répondent comme lui (prix, Original / Copie, Je livre / Coursier) sur `/vente/:id`. Les boutiquiers ne la voient pas et ne peuvent pas la chiffrer (règles). Ensuite tout est pareil : paiement à la livraison (Wave / Orange Money dessinés, pas actifs), coursier, code. Le réparateur qui vend voit « Mes ventes » sur l'accueil et ses ventes (+) avec ses achats (−) dans l'historique ; l'admin voit « 🔧 → 🔧 entre réparateurs ». Champs : `requests.audience` (`sellers` | `repairers`), recopié dans la course. « Hors ligne » coupe aussi ces demandes pour le réparateur. Une demande aux réparateurs reste ouverte **5 min** (au lieu de 3) : barre, accueil, expiration (`PEER_REQUEST_EXPIRY_MINUTES` sur Render).
- [ ] **« Autre pièce »** *(décision du porteur, déc. 2026)* : dernière tuile de la grille des pièces ; le réparateur tape son nom au récapitulatif (ex. « Sensor Face ID » d'iPhone 16 / 17, pièces démontées de téléphones bloqués), « Demander » bloqué tant qu'il est vide. `partId: "other"` + `partName` (≤ 40 caractères), affiché partout (`partLabel(id, partName)`, notifications comprises).

**Boutiquier**
- [ ] Tableau de bord temps réel avec **alarme sonore** à chaque nouvelle demande
- [ ] Ne recevoir que les demandes des **marques qu'il vend** (réglage du profil)
- [ ] **Accueil boutiquier, comme Wave** *(décision du porteur, déc. 2026)* : carte du jour (ventes), puis **les dernières demandes en avant** (sans réponse en haut, déjà chiffrées dessous), puis « En cours » (pièces à préparer), puis « Récent ». Une demande **sans réponse** s'affiche en grande carte d'alerte *(décision du porteur, déc. 2026)* : bandeau orange « Nouvelle demande » avec cloche qui bouge et heure, barre qui se vide en 3 min, pièce en grand, modèle, qualité voulue, réparateur + place, bouton « Répondre » ; une fois chiffrée, elle redevient une ligne simple. Ne restent à l'accueil que les demandes encore ouvertes de moins de **3 min** *(décision du porteur, déc. 2026 ; 20 min avant)* : prise par une autre boutique, répondue « Pas en stock » ou trop vieille → elle quitte l'accueil (les ventes sont dans « Historique »).
- [ ] Répondre : Disponible + prix (pavé numérique) + qualité (original / copie) ou Pas en stock
- [ ] Réponse vocale possible
- [ ] Voir quel coursier vient chercher la pièce (photo + nom)
- [ ] Confirmer la remise au coursier
- [ ] **Qui livre, choisi avec le prix** *(décision du porteur, déc. 2026)* : en répondant « Disponible », le boutiquier choisit **obligatoirement** « Je livre » ou « Coursier » (deux grandes tuiles, bouton Envoyer bloqué tant que rien n'est choisi). Le réparateur voit le **total qu'il paiera** : le prix seul si le boutiquier apporte (ex. 8 000 F), prix + frais de course avec un coursier (ex. 8 200 F ; frais de course : **200 F**, décision du porteur, déc. 2026, réglable par l’admin), avec l'icône correspondante. Quand le réparateur touche OK : « Je livre » → le boutiquier part tout de suite (saisit le code, encaisse, sans frais) ; « Coursier » → **alors seulement** la course part aux coursiers (alerte), et le boutiquier voit combien sont en ligne (« 0 » en rouge sinon).
- [ ] Si aucun coursier ne prend la course en **60 s**, relance : alarme chez le boutiquier et le réparateur (« Amagul coursier »), nouvelle alerte aux coursiers. Après **2 min** sans coursier, la course **sort de la file** des coursiers (statut `sans_coursier`) : alarme + notification + phrase wolof chez le boutiquier et le réparateur (« aucun coursier disponible ») ; le boutiquier choisit « Je livre » ou relance « Coursier ». « Je livre » reste possible à tout moment.
- [ ] **Chaque étape est alertée** (son + vibration + notification du téléphone) : nouvelle demande, offre, acceptation, course, coursier en route, pièce récupérée, livrée, aucun coursier. Appli ouverte mais cachée : notification locale (même tag que le push, pas de doublon). Le son est débloqué par n'importe quel toucher et relancé au retour dans l'appli.
- [ ] **Roue « Réglages » dans l'en-tête** *(décision du porteur, déc. 2026, à la place du bouton « En ligne »)* : un point vert / gris / rouge sur la roue garde l'état visible ; la feuille regroupe En ligne / Hors ligne (hors ligne : plus d'alerte de nouvelle demande, ni push, ni alarme), Son (alarmes et bips ; coupé, le téléphone vibre encore), Alarme + notifications (activer, tester), Installer ; le profil (nom, rôle, place) en haut de la feuille. Ronds de l'en-tête 44 × 44 (bien ronds). Logo **calé à gauche** dans l'en-tête, sur toutes les pages.
- [ ] **Le téléphone sonne même appli fermée** (PWA installée) : notification push FCM avec le son du téléphone ; nouvelle demande, course et offre restent à l'écran jusqu'au toucher. **Textes en français et détaillés** *(décision du porteur, déc. 2026, « comme les notifications de match »)* : titre = l'événement, 1re ligne = qui ➜ qui (🏪 boutique · place ➜ 🔧 atelier · place), puis pièce, modèle, montant, délai (`backend/app/logic/messages.py`). Boutons sous la notification : coursier **« Prendre »** (ouvre `/?prendre=<id>`, l'appli prend la course aussitôt) et « Voir » ; boutiquier **« ❌ Pas en stock »** (`/vente/<id>?pasenstock=1`, la réponse part aussitôt, jamais par-dessus un prix déjà donné) et « 💬 Répondre » ; réparateur **« ✅ Accepter »** (`/demandes/<id>?accepter=<offre>`, paiement à la livraison) et « 👀 Voir ». *(Décision du porteur, déc. 2026)* : la notification du téléphone ne s'affiche **que hors de l'appli** (appli fermée, cachée ou pas au premier plan) ; appli ouverte devant lui, l'alarme et l'écran suffisent. Quand le push marche sur le téléphone, plus de notification locale en double. Exige la clé VAPID (`VITE_FIREBASE_VAPID_KEY`, console Firebase → Cloud Messaging → Certificats Web Push) dans `.env.production.local` ; sans elle, aucune notification n'est possible.
- [ ] **Présence réelle** : l'appli ouverte écrit `users.lastSeen` toutes les 90 s ; « en ligne » = « En ligne » choisi **et** vu il y a moins de 4 min. Le réparateur voit **combien de boutiquiers de la marque sont en ligne** avant d'envoyer et pendant l'attente des prix (0 → rouge + « Amul boutiquier bu ci ligne ») ; boutiquier et réparateur voient combien de coursiers sont en ligne pendant la recherche.

**Coursier**
- [ ] Inscription avec photo du visage, téléphone, parrain (boutiquier ou réparateur qui le connaît)
- [ ] Compte actif seulement après validation par l'administrateur
- [ ] Bouton Disponible / Pas disponible (le même réglage que « En ligne » dans l'en-tête)
- [ ] Alerte sonore quand une course est ouverte ; le premier qui accepte la prend (verrou côté serveur)
- [ ] Écran course : où récupérer (place du boutiquier), où livrer (place du réparateur)
- [ ] Saisie du code de livraison pour clôturer
- [ ] Historique et total des courses du jour
- [ ] **Plusieurs courses à la fois (jusqu'à 3)** *(décision du porteur, déc. 2026)* : une course en cours ne cache jamais les nouvelles ; elles s'affichent dessous avec l'alarme. Carte détaillée : boutique (nom + place) ──▶ atelier (nom du réparateur + place), modèle, pièce, gain et montant à encaisser (pas de numéro de téléphone). Avant d'avoir la pièce, le coursier peut **abandonner** : la course repart aux autres coursiers, boutiquier et réparateur alertés.
- [ ] Un seul toucher « Alarme » débloque le son **et** active les notifications ; le serveur envoie aussitôt une notification de test.
- [ ] **Une course ouverte vit 2 min** *(décision du porteur, déc. 2026)* : une barre orange se vide sur la carte ; si personne ne l'a prise, elle disparaît de l'écran des coursiers pour toujours (le serveur la passe `sans_coursier` et prévient boutiquier et réparateur, même si leurs applis sont fermées). Seule une relance « Coursier » du boutiquier crée une nouvelle carte. Une course prise va dans « En cours » puis dans l'historique.
- [ ] Les courses ouvertes restent visibles même « Pas disponible » ; « Prendre » le remet disponible. Une course restée en mémoire alors qu'elle n'est plus à lui (finie, reprise, effacée) est retirée automatiquement (`courierSync`) : il ne reste jamais bloqué sans rien voir.
- [ ] **Traçabilité** (tous les rôles) : « Historique » liste les ventes / courses ; toucher une ligne ouvre le détail : pièce, qualité, boutiquier, coursier, réparateur, places, pièce + course = total, payé ou non, et chaque étape avec son heure (demandée, prix accepté, coursier appelé, pris, récupérée, livrée, argent remis). Le réparateur voit ce suivi sur sa demande, et avant OK le détail du prix (pièce + coursier = total).
- [ ] **Une page par traitement, l'accueil reste une liste** *(décision du porteur, déc. 2026)* : l'accueil ne montre que des lignes (comme Wave) ; toucher une ligne ouvre la page de traitement, et l'appli y va d'elle-même quand c'est à lui d'agir. Boutiquier `/vente/:id` (répondre → retour à l'accueil ; offre acceptée → préparer, qui livre, remise, argent reçu → retour à l'accueil). Coursier `/livraison/:id` (après « Prendre » : aller chercher, apporter, code → retour à l'accueil). Réparateur `/demandes/:id` (après l'envoi ; livrée et coursier noté → retour à l'accueil). Le détail d'une vente finie reste dans « Historique ».
- [ ] **Menu « ⋯ » Supprimer** *(décision du porteur, déc. 2026)* : trois petits points discrets à côté du statut de chaque ligne / carte. « Supprimer » retire la ligne de **ses** écrans seulement (`users/{uid}/hidden/{id}`), jamais chez les autres. Réparateur : demande ouverte → « Annuler et supprimer », finie / annulée / expirée → « Supprimer », pas de menu pendant la livraison. Boutiquier : demandes reçues et ventes finies. Coursier : courses ouvertes et courses finies.
- [ ] **Accueil comme Orange Money** *(décision du porteur, déc. 2026)* : en haut une carte or pâle à motif (rôle, nom, place, chiffre du jour) avec, à droite à la place du QR code, un carré blanc « Photo » qui ouvre l'appareil photo ; dessous une grille de services en tuiles blanches arrondies (icône colorée dans un carré pâle + un mot) : réparateur « Commander » (tuile or sur deux colonnes, elle ouvre l'arène) · Rechercher · Historique ; boutiquier Demandes · En cours · Rechercher · Historique ; coursier Courses · En cours · Rechercher · Historique. Puis les listes. Pas d'icône sombre.
- [ ] **Onglet « Rechercher »** *(décision du porteur, déc. 2026)* : comme la recherche Google par image. Carte « Prendre en photo » (l'appareil photo s'ouvre tout de suite : `/identifier?camera=1`), barre de recherche dans le catalogue (marque, modèle, surnom, année) avec un bouton photo, puces de marques, « Les plus demandés » ; toucher un modèle ouvre sa fiche (photo, année, pièces souvent changées ; réparateur : « Commander une pièce » pré-rempli). Ouvert aussi sans compte.
- [ ] **Navigation simple, même structure pour les 3 rôles** *(décision du porteur, déc. 2026, inspirée de Wave / Orange Money)* : barre d'onglets en bas « Accueil / Rechercher / Historique / Profil » (icône + mot + voix). Chaque accueil suit le même ordre : carte du jour (rôle, nom, place, chiffre du jour en très gros : gains du coursier, ventes du boutiquier, demandes en cours du réparateur) → « En cours » épinglé → action principale (courses ouvertes, demandes reçues, cercle Demander) → « Récent » (3 lignes + « Tout voir »). L'historique est groupé par jour (« Aujourd'hui », « Hier », date) avec le total du jour ; chaque ligne (icône pièce, modèle, 🏪 place → 🔧 place, heure, montant +/−, pastille de statut) ouvre le détail.

**Administrateur**
- [ ] Valider ou refuser les coursiers
- [ ] Gérer le catalogue (marques, modèles, pièces, icônes, audios)
- [ ] **Page « Catalogue » du tableau de bord** *(décision du porteur, déc. 2026 : jamais besoin de la console Firebase)* : marques (nom, couleur, ordre du cercle, supprimer si plus aucun modèle), modèles (nom, année, surnoms, caméras, photo du dos, pièces souvent changées, supprimer), pièces (nom, photo, ordre de la grille, « Retirer » : plus proposée, le nom reste pour les anciennes demandes). Photos compressées en WebP et gardées par le serveur (`catalog/models|parts/…`, admin seulement, épargnées par « Tout effacer »). Les noms des pièces viennent du catalogue partout (`partLabel`, et `part_names` côté serveur pour les notifications).
- [ ] Voir les indicateurs du pilote (§11)
- [ ] **Tableau de bord `/admin`** *(décision du porteur, déc. 2026)* : tout le système en direct, qui fait quoi et quand. Vue d'ensemble (chiffres du jour comparés à hier, en ligne par rôle, en cours / bloquées, 14 jours, par heure, pièces / modèles / boutiques), En direct (journal `events` en phrases, écrit par le serveur à chaque action), Transactions (filtres, détail : offres, étapes avec l'heure, journal), Utilisateurs (détail : transactions et actions), Coursiers (valider, suspendre, argent en main), Réglages (frais, plafond, connexion de test, validation des coursiers). Export CSV. Accès *(décision du porteur, déc. 2026)* : **e-mail + mot de passe, jamais un numéro de téléphone**. Un lien discret « v1.0 » en bas à gauche de la page d'accueil mène à `/admin` ; sans session admin, `/admin` affiche la connexion (e-mail, mot de passe, « mot de passe oublié »). Le serveur (`adminLogin`) n'accorde le rôle `admin` qu'aux adresses de `ADMIN_EMAILS` (Render) connectées par mot de passe. Comptes créés dans la console Firebase → Authentication (fournisseur « E-mail/Mot de passe » activé).

### 5.2 Version 2
- Paiement intégré Wave / Orange Money
- Plusieurs marchés et bâtiments
- Plan schématique du bâtiment (étages, couloirs, places numérotées) pour guider le coursier
- Classement des modèles les plus demandés par marché
- Abonnement boutiquier mis en avant

## 6. Accessibilité : utilisateurs non lettrés (exigence principale)

**Règle d'or : chaque écran doit se comprendre en regardant, sans lire.**

1. **Images avant le texte** : silhouettes de téléphones pour les modèles, icônes dessinées pour chaque pièce (écran, batterie, connecteur de charge, micro, haut-parleur, caméra avant, caméra arrière, nappe, vitre arrière, bouton). Le texte est une légende secondaire.
2. **Voix en wolof, avec une vraie voix sénégalaise** : voir §6 bis.
3. **Voix au lieu du clavier** : notes vocales pour les précisions et les réponses.
4. **Chiffres OK** : les prix et numéros de place sont affichés en chiffres ; saisie via un grand pavé numérique (style Wave).
5. **Couleur + icône + son pour chaque état**, jamais la couleur seule.
6. **Cibles tactiles ≥ 48 px** (56 px avant déc. 2026 : le porteur a trouvé l'appli trop grosse sur téléphone, textes et icônes réduits d'environ 15 %), une seule action principale par écran.
7. **Confirmation multisensorielle** : son + vibration + animation à chaque action réussie.
8. **Lisible en plein soleil** : contraste élevé (WCAG AA minimum pour tout texte).
9. **Saisie quasi nulle** : nom, place et marques sont réglés une fois à l'inscription.

## 6 bis. Annonces vocales en wolof (OBLIGATOIRE)

> ⏸ **Voix retirée de cette version** *(décision du porteur, déc. 2026)* : plus d'annonce vocale, de note vocale (demande, réponse du boutiquier), de nom enregistré à l'inscription, ni de réglage « Voix » ; le lien admin « Voix » est caché. Un seul interrupteur : `VOICE_ENABLED = false` dans `src/lib/features.ts` (le code reste, repasser à `true` pour la version avec les vraies voix). Les alarmes et vibrations restent (pas de bulle d'erreur). Tout ce qui suit s'applique quand la voix reviendra.

> **Règle non négociable : l'application parle wolof.** Toute annonce vocale entendue par un utilisateur est en wolof, avec une voix sénégalaise. Le français n'est jamais utilisé comme voix de secours en production (seulement en développement, signalé par un avertissement dans la console). Les mots techniques que tout le monde dit en français au marché (écran, batterie, iPhone 15, Samsung A12) sont acceptés **à l'intérieur** d'une phrase wolof.

Il n'existe pas de voix wolof correcte dans les navigateurs : la voix vient d'**enregistrements humains** (voix sénégalaise), assemblés par l'application.

**Contrôle qualité obligatoire**
- Un script `npm run check:voix` liste chaque clé de phrase utilisée dans le code et échoue s'il manque l'enregistrement wolof correspondant. Il tourne avant chaque déploiement.
- Toute nouvelle fonctionnalité qui affiche un message ajoute sa clé de phrase et son texte wolof dans `src/lib/phrases.ts` **dans le même commit**.
- Les textes wolof sont validés par un locuteur du marché avant l'enregistrement (colonne `validated: true`).

**Perspective (v2) : voix de référence**
- Le porteur du projet fournira un ou plusieurs enregistrements de référence (sa voix ou une voix choisie).
- À évaluer : synthèse vocale wolof entraînée ou adaptée sur cette voix de référence, pour dire n'importe quel nom, prix ou numéro sans enregistrer chaque morceau. À ne mettre en production qu'après un test d'écoute avec de vrais utilisateurs du marché ; les enregistrements humains restent la référence en attendant.

**Principe : des morceaux enregistrés une fois, enchaînés automatiquement.**
- **Phrases fixes** (clé → fichier) : `envoyee`, `nouvelle`, `bereb` (place), `dispo`, `indispo`, `accepte`, `prepare`, `course`, `demci` (va chez), `yobbu` (apporte à), `vient`, `codeok`, `codeko`, `livree`, `recu`, `regarde`.
- **Chiffres 0 à 9** : pour lire les numéros de place et les codes chiffre par chiffre (« bërëb ñett ñaar » pour Place 32).
- **Noms** : chaque boutiquier, réparateur et coursier enregistre **son nom** à l'inscription (2 s). Il est rejoué dans les annonces (« Demal ci *Boutique Fall*, bërëb ñett ñaar »).
- **Mots techniques** (écran, batterie, iPhone 15…) : au marché on les dit en français ; ils peuvent être lus par la synthèse vocale française ou enregistrés.

**Annonces obligatoires** (séquences) :
| Événement | Qui entend | Séquence |
|---|---|---|
| Demande envoyée | Réparateur | `envoyee` + pièce + modèle |
| Nouvelle demande | Boutiquier | `nouvelle` + pièce + modèle + `bereb` + chiffres de la place |
| Pièce disponible | Réparateur | nom boutique + `dispo` + prix |
| Pas en stock | Réparateur | nom boutique + `indispo` |
| Réparateur accepte | Réparateur | `accepte` + code chiffre par chiffre |
| Nouvelle course | Coursier | `course` + `demci` + nom boutique + `bereb` + place |
| Course prise | Coursier | `demci` + nom boutique + `bereb` + place |
| Pièce récupérée | Coursier | `yobbu` + nom atelier + `bereb` + place |
| Code bon / faux | Coursier | `codeok` + montant / `codeko` |
| Livraison, argent reçu | Réparateur, boutiquier | `livree`, `recu` |

**Implémentation**
- Fichiers audio courts (≤ 4 s, format léger : Opus/WebM ou AAC), stockés dans Firebase Storage `audio/wo/{clé}` et `audio/noms/{uid}` ; mis en cache sur le téléphone (service worker) pour marcher avec une connexion faible.
- Lecteur en file d'attente : un nouvel événement coupe l'annonce en cours ; l'alarme sonne d'abord, l'annonce suit.
- ~~Texte wolof affiché en même temps (sous-titre)~~ : **bandeau de sous-titres retiré** *(décision du porteur, déc. 2026)* tant qu'il n'y a pas de vraies voix ; le composant `SubtitleBar` est gardé pour cette version.
- Écran admin « Voix » : liste des clés, texte wolof modifiable, bouton écouter, bouton enregistrer/remplacer (micro du téléphone via MediaRecorder dans la vraie appli).
- Bouton « Voix » activé par défaut, désactivable.
- **Prix en wolof** : les prix se disent souvent en *dërëm* (1 dërëm = 5 F) ; la lecture des montants en wolof demande un module de nombres (unités, dizaines, *téeméer*, *junni*) validé avec des locuteurs. En attendant, montant lu en français et affiché en très gros.
- Piste v2 à évaluer : synthèse vocale wolof par modèle open source (qualité à tester avec des utilisateurs avant de remplacer les enregistrements).
- **Les textes wolof proposés dans la démo sont des brouillons** : les faire valider par des locuteurs du marché avant l'enregistrement.

## 7. Design

### 7.1 Couleurs (choix du porteur : **blanc dominant, or en accent**, pas de fonds sombres)

Tous les fonds (pages, en-tête, bandeaux, cartes) sont **blancs**. L'or sert aux accents : bordures, boutons principaux, icônes, onglet actif, chiffres clés, cercle de sélection.

| Jeton | Valeur | Usage | Contraste sur blanc |
|---|---|---|---|
| `--white` | `#FFFFFF` | Fond de toutes les surfaces | — |
| `--gold` | `#D4AF37` | Accent : boutons principaux, bordures, onglet actif, anneau de progression, ligne sous l'en-tête | surfaces seulement |
| `--on-gold` | `#2B1D0E` | Texte **posé sur l'or** (boutons dorés) | 7,8:1 sur or |
| `--gold-accent` | `#9A7410` | Or profond : **icônes, prix et chiffres ≥ 24 px** | 4,3:1 (AA grand texte / icônes) |
| `--gold-deep` | `#8C6A0F` | **Texte doré courant** (libellés, sous-titres) | 5,0:1 ; 4,5:1 sur or pâle |
| `--gold-soft` | `#FBF3DA` | Or pâle : fonds doux, halo de sélection | — |
| `--gold-light` | `#F3E3A6` | Anneaux, bordures douces | surfaces seulement |
| `--ink` | `#2B1D0E` | Texte principal (brun très foncé) | 16:1 |
| `--wait` | orange `#E8871E` | En attente | toujours avec une icône |
| `--ok` | vert `#1F9D63` | Disponible / livré | toujours avec une icône |
| `--no` | rouge `#C8452F` | Pas en stock / annulé | toujours avec une icône |
| `--move` | bleu `#2F7FD1` | En route | toujours avec une icône |

⚠️ Contraste WCAG AA minimum partout :
- **Jamais de texte blanc sur l'or** (2,1:1) : le texte des boutons dorés est en `--on-gold`.
- `#9A7410` ne passe pas AA pour le petit texte (4,3:1) : il est réservé aux icônes et aux grands chiffres ; le petit texte doré utilise `#8C6A0F`, visuellement quasi identique.
- Couleurs de statut : jamais seules, toujours avec une icône (et un son, §6). En fond plein, le texte blanc ne passe AA que sur le rouge et le bleu ; sur l'orange et le vert, utiliser `--ink` ou une pastille blanche bordée de la couleur.
- Le brun `--ink` sert **uniquement au texte**, jamais comme fond.

### 7.1 bis Photos réelles (refonte)

- Modèles : photo du **dos**, fond détouré, WebP, dans `public/phones/{modelId}.webp` (ex. `apple-iphone-xr.webp`). Pièces : `public/parts/{partId}.webp`.
- Le seed (`npm run seed`) ne renseigne le champ `photo` que si le fichier existe : pas de requête 404 en 3G. Sans photo, l'appli affiche la silhouette SVG (`ModelPhoto`) ou l'icône dessinée.
- Poids visé : ≤ 30 Ko par photo (≈ 400 px de haut), sans logo de marque visible (§7.3).

### 7.2 Structure en cercle (inspirée de l'arène de lutte sénégalaise)

- **Accueil réparateur, simple comme Wave** *(décision du porteur, déc. 2026)* : carte du jour (payé aujourd'hui), **un seul gros bouton doré « Commander »** juste dessous, « En cours » avec l'étape de chaque demande en 4 icônes (envoyée → prix → coursier → livrée), 2 boutons ronds Photo et Historique, « Récent ». Toucher « Commander » ouvre **l'arène** (le porteur tient au cercle : ne jamais le retirer).
- **Arène (première étape de Commander)** : un grand cercle doré. Au centre, le bouton **Demander** (icône téléphone + éclair). Autour, en anneau, les **marques regroupées** comme les lutteurs autour de l'arène.
- Toucher une marque ouvre le **carrousel des modèles** : défilement horizontal aimanté, photo centrale en grand, voisines plus petites et inclinées ; les plus demandés en premier, « ? » (je ne sais pas) en dernier. Toucher une voisine la centre, toucher le centre la choisit.
- **Anneau de progression** autour du bouton central : il se remplit à chaque étape (Marque → Modèle → Pièce → Photo → Envoyer).
- Pièces : **grille de 2 colonnes** de grandes photos. Récapitulatif : grande photo du téléphone avec la photo de la pièce devant, 3 pastilles de qualité, un seul bouton doré « Demander ».
- Transitions « héros » (`layoutId`) : la photo choisie glisse vers l'écran suivant.
- Sur petits écrans (≤ 360 px), le cercle passe en grille 3×3 avec le bouton central au milieu.

### 7.3 Marques
Ne **pas** utiliser les logos officiels (marques déposées). Utiliser le nom de la marque dans un cercle de couleur + une silhouette de téléphone typique.

### 7.3 bis Motion design (animations)

L'application doit être **animée, claire et professionnelle**, sans devenir lente sur un Android d'entrée de gamme. Les animations servent à **guider** (montrer quoi toucher, confirmer une action, signaler une alerte), pas à décorer.

**Règles de base (« UI animation »)**
- Durées : **150–250 ms** pour les micro-interactions, 300–450 ms pour les changements d'écran. Rien au-delà de 600 ms sauf les boucles d'attente.
- N'animer que **`transform` et `opacity`** (fluide même sur petit téléphone). Pas d'animation de `width`, `height`, `top`, `left`, ni d'ombres lourdes en boucle.
- Courbes : sortie douce (`ease-out`) pour ce qui apparaît, ressort léger (spring) pour les éléments qu'on touche.
- Respecter `prefers-reduced-motion` : animations coupées ou réduites à un fondu.

**Bibliothèques retenues (stack React)**
- **Motion** (`motion`, ex-Framer Motion) : transitions entre écrans, apparitions en cascade, ressorts, `AnimatePresence`, `layoutId` pour les transitions « héros ».
- **CSS pur** (keyframes) pour les boucles légères : halo doré qui respire autour du bouton central, pulsation de l'alarme, scintillement or.
- **Lottie** (`lottie-web` ou `@lottiefiles/dotlottie-web`), facultatif : petites illustrations animées (coursier qui roule, pièce qui arrive, succès).
- **three.js** : **pas dans le MVP**. Éventuellement en v2 pour un téléphone en 3D qui tourne sur l'écran d'identification, seulement si les tests sur Android d'entrée de gamme restent fluides (chargement différé, jamais sur le chemin critique).
- Flutter Animations : non concerné (l'application est une PWA React).

**Animations attendues, écran par écran**
| Moment | Animation |
|---|---|
| Ouverture de l'appli | Logo or qui se dessine, puis fondu vers l'accueil (≤ 1 s, une seule fois par session) |
| Cercle des marques / modèles / pièces | Les tuiles arrivent en cascade autour du centre (rotation + échelle, 30 ms de décalage entre tuiles) ; l'anneau de progression or se remplit à chaque étape |
| Toucher une tuile | Léger enfoncement (scale 0.94) puis ressort ; la tuile choisie glisse vers le centre (transition « héros » avec `layoutId`) |
| Identification photo | Cadre de scan or qui balaie la photo pendant l'analyse ; le résultat monte en fondu ; la barre de confiance se remplit |
| Envoi d'une demande | La carte se réduit et part vers le haut (effet « envoyé »), coche verte animée |
| Nouvelle demande (boutiquier) / nouvelle course (coursier) | Carte qui tombe en haut de la liste avec ressort, halo or pulsé 3 fois, vibration du téléphone, alarme puis annonce wolof |
| Changement de statut | La pastille de couleur change avec un fondu et une petite icône animée (horloge → coche, vélo qui roule) |
| Code de livraison | Les 4 cases apparaissent une par une ; secousse rouge si code faux, explosion de confettis or si code bon |
| Listes | Apparition en cascade, suppression en fondu + glissement |

**Skills Claude Code**
- Le porteur du projet a repéré des skills de motion design (cités dans une vidéo : motion design, kit d'animations, three.js, CSS animation, UI animation). Leur existence et leur contenu n'ont **pas été vérifiés** : si ces skills sont installés dans le projet, Claude Code les utilise **en respectant les règles ci-dessus** (durées, transform/opacity, reduced-motion, performance Android). En cas de conflit, **ce fichier a priorité**.

### 7.4 Typographie
Police sans-serif très lisible (ex. Inter ou Nunito), corps ≥ 17 px, chiffres de prix ≥ 28 px.

## 8. Catalogue des modèles

- Couverture initiale : iPhone (6 → dernière génération), Samsung Galaxy A / S / Note, Tecno (Spark, Camon, Pova), Infinix (Hot, Note, Smart), Itel, Xiaomi / Redmi, Oppo, Huawei.
- Stocké en base (pas en dur dans le code) pour que l'admin l'enrichisse : `brands`, `models`, `parts`.
- Chaque modèle : `id`, `brandId`, `name`, `aliases[]`, `silhouette` (SVG), `releaseYear`, `requestCount` (pour trier par popularité).
- Option **« Autre / je ne sais pas »** : la photo suffit, le boutiquier identifie.

## 9. Agent IA : reconnaissance par photo (MVP)

- Le réparateur prend la photo → l'agent propose **2 ou 3 modèles probables** + la pièce probable (ex. écran fissuré) → le réparateur confirme d'un toucher.
- **L'agent propose, il ne décide jamais seul** : certains modèles se ressemblent (iPhone XR / 11, Galaxy A-series).
- Conseils pour une bonne photo, affichés en images : dos du téléphone (bloc caméra), ou écran Réglages → Informations.
- Implémentation : modèle de vision (ex. API Gemini) appelé **depuis le serveur** (Cloud Function), jamais depuis le client, pour protéger la clé API.
- Sortie structurée JSON : `{ candidates: [{modelId, confidence}], part: "screen" | ..., notes }`, validée contre le catalogue.
- Journaliser les corrections du réparateur pour mesurer la précision.

## 9 bis. Les places

- Les places sont dans **un bâtiment**, chacune porte un **numéro**. C'est la seule information de localisation nécessaire au MVP.
- Chaque utilisateur enregistre son numéro de place (et l'étage / le couloir si besoin) une fois, au profil.
- L'écran du coursier affiche en très gros : « Prendre à **Place 32** → Livrer à **Place 14** ».
- **Trajet visuel** (`CourseRoute`, même dessin pour le coursier, le boutiquier qui livre et le réparateur) : boutique (photo, place en ≥ 40 px) ── route pointillée ──▶ atelier. Aller chercher : la boutique est la cible (anneau bleu qui pulse). Apporter : boutique cochée verte, le coursier roule avec la pièce vers l'atelier. Transform/opacity seulement, 60 i/s mesurés à CPU ×4.
- Pas d'utilisation des caméras de surveillance du bâtiment (accès non garanti, données sensibles, pas nécessaire).
- v2 : plan schématique dessiné du bâtiment avec les places numérotées.

## 10. Architecture technique

### 10.1 Choix recommandés
**Stack retenue (simple, rapide, temps réel) : React + Vite + TypeScript (PWA) + Firebase, hébergé sur Firebase Hosting.**

- **Client** : PWA (React + Vite + TypeScript), installable sur l'écran d'accueil, pas besoin du Play Store pour le pilote. Styles en CSS simple avec jetons (`tokens.css`), pas de framework UI lourd.
- **Backend** : Firebase
  - **Auth** : numéro + code secret à 4 chiffres vérifié par le serveur, qui renvoie un jeton Firebase (custom token) *(déc. 2026, à la place du SMS)*. Admin : e-mail + mot de passe.
  - **Firestore** : données temps réel.
  - **Cloud Messaging (FCM)** : notifications push même application fermée (Android OK ; iOS seulement si la PWA est ajoutée à l'écran d'accueil).
  - **Storage** : photos et notes vocales.
  - **Cloud Functions** : attribution des courses (verrou), génération du code de livraison, appel IA, expiration des demandes.
- **Hébergement** : **Firebase Hosting** (sous-domaine gratuit `*.web.app`), pas besoin d'acheter un nom de domaine au départ.
- **Offre Firebase** : les Cloud Functions demandent l'offre Blaze (paiement à l'usage, avec quota gratuit). Mettre une **alerte de budget** dès l'activation.
- **IA** : API Gemini (modèle vision) appelée depuis une Cloud Function `identifyPhone`.

> **Décision du porteur (déc. 2026) : pas d'offre Blaze pour le pilote.** Les Cloud Functions et Storage sont remplacés par une **API FastAPI** (`backend/`, hébergée gratuitement sur Render) : attribution, code de livraison, appel IA, notifications, photos et audios (stockés dans Firestore). Partout où ce document dit « Cloud Function » ou `/functions`, lire **`backend/`**. Firebase reste utilisé en offre gratuite : Auth, Firestore, Hosting, FCM.

### 10.2 Modèle de données (Firestore)

```
users/{uid}
  role: "repairer" | "seller" | "courier" | "admin"
  name, phone, photoUrl
  market, aisle, place            // ex. "Allée B", "Place 14"
  brands: string[]                // boutiquier : marques vendues
  courier: { status: "pending"|"active"|"suspended", sponsorUid, available: bool, rating, deliveries }

requests/{id}
  repairerUid, brandId, modelId, partId, quality
  photoUrl, voiceNoteUrl, note
  status, acceptedOfferId, courseId
  createdAt, updatedAt

requests/{id}/offers/{offerId}
  sellerUid, price, quality, available: bool, voiceNoteUrl, createdAt

courses/{id}
  requestId, offerId, sellerUid, repairerUid, courierUid
  pickupPlace, dropoffPlace
  deliveryCode (haché côté serveur), status, fee
  piecePrice, amountToCollect      // paiement à la livraison
  paymentStatus: "pending" | "collected" | "handed_to_seller"
  createdAt, pickedUpAt, deliveredAt

catalog/brands/{id}, catalog/models/{id}, catalog/parts/{id}
ratings/{id}
```

### 10.3 Règles et sécurité
- Règles Firestore par rôle : un réparateur ne lit que ses demandes ; un boutiquier lit les demandes ouvertes de ses marques ; un coursier voit, avant de prendre, le résumé d'une course ouverte (noms, places, modèle, pièce, montants : décision du porteur, déc. 2026), et le reste seulement après l'avoir prise.
- Attribution d'une course : **transaction côté serveur** (premier arrivé, une seule attribution).
- Code de livraison : généré et vérifié côté serveur, jamais exposé au coursier avant la remise.
- Pièce d'identité des coursiers : vérifiée par l'admin **sans stocker le numéro** si possible (juste « vérifiée le JJ/MM par X »).
- Clés API (IA, paiement) uniquement dans les Cloud Functions.

### 10.4 Temps réel et alertes
- Écoute Firestore `onSnapshot` quand l'appli est ouverte ; FCM quand elle est fermée.
- Le son de l'alarme nécessite une première interaction (règle des navigateurs) : afficher un gros bouton « Activer l'alarme » au premier lancement.
- Sons distincts : nouvelle demande, offre reçue, course disponible, livraison confirmée.

## 11. Paiement (MVP → v2)
- **MVP : paiement à la livraison.** Le réparateur paie au coursier (prix de la pièce + frais de course) au moment où il reçoit la pièce, puis le coursier remet le prix de la pièce au boutiquier.
- L'écran coursier affiche en gros le **montant à encaisser** ; le réparateur voit le même montant.
- Étapes tracées : `collected` (coursier a encaissé, confirmé avec le code de livraison) → `handed_to_seller` (boutiquier confirme avoir reçu l'argent).
- Limiter le risque : plafond de montant par course pour les nouveaux coursiers, historique visible par l'admin.
- Frais de course : montant à fixer avec les acteurs du marché (paramètre admin).
- **v2** : intégration de l'API Wave / Orange Money, commission plateforme.

## 12. Pilote et indicateurs

- **Périmètre** : une allée, quelques réparateurs, 2–3 boutiquiers, 2 coursiers, 2 semaines.
- **Indicateurs** :
  - nombre de demandes par jour
  - temps moyen demande → offre
  - temps moyen acceptation → livraison
  - taux de demandes sans offre
  - nombre de courses par coursier et revenus générés
  - retours qualitatifs (entretiens en wolof)

## 13. Phases de développement

1. **Socle** : projet Vite + Firebase, PWA installable (manifest, bouton « Ajouter à l'écran d'accueil »), inscription par téléphone + profil, rôles, design system (couleurs, cercle, icônes, animations de base), système de phrases wolof (`phrases.ts` + lecteur audio).
2. **Identification par photo** : Cloud Function `identifyPhone` + écran résultat (fonction phare de la démo).
3. **Demande réparateur** : parcours guidé en cercle, photo, note vocale, catalogue.
4. **Tableau de bord boutiquier** : temps réel, alarme, offres.
5. **Coursiers** : inscription, validation admin, attribution, code de livraison, encaissement à la livraison.
6. **Audio wolof** sur tous les écrans + tests avec de vrais utilisateurs non lettrés.
7. **Notifications push (FCM)** + PWA installable.
8. **Admin et indicateurs**.
9. *(v2)* Paiement mobile, plan du bâtiment.

À la fin de chaque phase : démo sur le terrain avant de passer à la suivante.

## 14. Structure du dépôt (proposée)

```
/src
  /app            routes, layout, garde par rôle, transitions d'écran
  /motion         variantes Motion partagées (cascade, ressort, héros), keyframes CSS
  /features
    /auth         connexion par numéro + code SMS
    /identify     identification du téléphone par photo
    /request      parcours réparateur
    /seller       tableau de bord boutiquier
    /courier      écrans coursier
    /admin
  /components     Circle, PartIcon, BrandBadge, NumPad, StatusPill, VoiceButton, AudioHint
  /lib            firebase.ts, sounds.ts, audio.ts (file d'annonces wolof), phrases.ts (clés + textes wolof), install.ts (PWA), image.ts (compression)
  /styles         tokens.css
/assets
  /icons/parts    SVG des pièces
  /silhouettes    SVG des modèles
  /audio/wo       enregistrements wolof (phrases + chiffres 0-9 ; les noms sont dans Storage)
  /audio/fr
  /sounds         alertes
/functions        Cloud Functions (identifyPhone, attribution, code, expiration)
firestore.rules
```

## 15. Consignes pour Claude Code

- Toujours vérifier une fonctionnalité contre §6 (accessibilité) avant de la considérer terminée : **un écran sans icône ni audio n'est pas terminé**.
- **L'application parle wolof** (§6 bis) : aucune annonce vocale en français en production ; chaque message ajouté vient avec sa clé de phrase wolof.
- Toute animation respecte §7.3 bis (≤ 250 ms pour les micro-interactions, transform/opacity uniquement, reduced-motion).
- Pas de texte long dans l'interface : libellés de 1 à 3 mots maximum.
- Ne jamais coder le catalogue en dur : lire depuis Firestore (seed via script `scripts/seed-catalog.ts`).
- Toute logique d'attribution, de code ou d'appel IA passe par `/functions`.
- Compresser images (≤ 150 Ko) et audio (≤ 30 s, format léger) avant envoi : les forfaits data coûtent cher.
- Tester sur un Android d'entrée de gamme et en connexion lente (throttling 3G) ; les animations doivent rester à 60 i/s (profil Performance de Chrome).
- Commits petits et clairs, en anglais. Une phase = une branche.
- **La démo existante (prototype PièceVite v2) sert de référence visuelle et de parcours** : reproduire ses écrans (accueil en cercle, identification photo, demande guidée, tableau de bord boutiquier avec alarme, écran coursier, code de livraison).
- Commandes : `npm run dev`, `npm run build`, `npm run lint`, `firebase emulators:start` (développer contre les émulateurs, pas la prod).

## 16. Questions ouvertes

- Montant des frais de course et partage coursier / plateforme ?
- Plafond d'argent qu'un nouveau coursier peut encaisser ?
- Validation des textes wolof par des locuteurs du marché ; qui prête sa voix pour les phrases fixes ?
- Un boutiquier peut-il aussi être coursier pour ses propres pièces ?
- Que faire si la pièce livrée ne convient pas (retour, échange) ?
- Nom définitif de l'application ?
