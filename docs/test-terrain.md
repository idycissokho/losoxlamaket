# Test terrain : voix wolof et utilisateurs non lettrés (phase 6)

Objectif : vérifier que **chaque écran se comprend en regardant et en écoutant, sans lire** (CLAUDE.md §6).

## 1. Avant le test : enregistrer les voix

1. Faire relire chaque texte wolof par **un locuteur du marché** (écran admin « Voix », case « Validé »).
2. Enregistrer chaque phrase avec **une voix sénégalaise** (bouton micro, ≤ 4 s, endroit calme).
3. `npm run voix:pull` puis `npm run check:voix` : doit afficher « OK ». Le déploiement est bloqué sinon.
4. Chaque testeur enregistre **son nom** à l'inscription (rejoué dans les annonces).

## 2. Participants

- 3 réparateurs, 2 boutiquiers, 2 coursiers, dont **au moins 3 personnes qui ne lisent pas le français**.
- Leur propre téléphone (Android d'entrée de gamme de préférence), connexion du marché.

## 3. Tâches à observer (sans aider, sans montrer)

| #   | Qui        | Tâche                                                   | Réussi si…                     |
| --- | ---------- | ------------------------------------------------------- | ------------------------------ |
| 1   | Tous       | Installer l'appli sur l'écran d'accueil                 | Icône PièceVite visible        |
| 2   | Tous       | S'inscrire (numéro, code SMS, profil, nom à voix haute) | Arrive sur son écran d'accueil |
| 3   | Visiteur   | Photographier un téléphone et dire le modèle trouvé     | Répète le bon modèle           |
| 4   | Réparateur | Demander un écran d'iPhone XR                           | Demande envoyée, coche verte   |
| 5   | Boutiquier | Entendre l'alarme, répondre « Dispo » avec un prix      | Offre reçue chez le réparateur |
| 6   | Réparateur | Choisir l'offre, donner le code au coursier             | Code dit à voix haute          |
| 7   | Coursier   | Prendre la course, aller à la bonne place               | Arrive à la bonne place        |
| 8   | Coursier   | Saisir le code, encaisser                               | Confettis, montant juste       |
| 9   | Boutiquier | Confirmer l'argent reçu                                 | Statut « Terminée »            |

## 4. À noter pour chaque tâche

- Temps, nombre d'hésitations, demandes d'aide.
- **A-t-il compris l'annonce wolof ?** (lui demander de la répéter avec ses mots)
- Mots wolof mal compris ou mal prononcés → corriger dans l'écran « Voix », réenregistrer.
- Icônes mal comprises → noter laquelle et ce que la personne a cru.

## 5. Critères pour passer à la phase suivante

- ≥ 80 % des tâches réussies **sans aide** par les personnes qui ne lisent pas.
- Aucune annonce wolof jugée incompréhensible par plus d'une personne.
- Retours qualitatifs recueillis en wolof (entretien de 10 min par personne).
