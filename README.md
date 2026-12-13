# PièceVite

PWA React + Vite + TypeScript + Firebase. Spécification complète : [CLAUDE.md](CLAUDE.md).

## Démarrer (développement, contre les émulateurs)

```bash
npm install
cp .env.example .env.local      # VITE_USE_EMULATORS=true
npm run emulators               # Auth + Firestore (UI : http://127.0.0.1:4000)
npm run seed                    # catalogue de base
npm run api                     # API FastAPI sur http://127.0.0.1:8000 (uv requis)
npm run dev                     # http://localhost:5173
```

Le code SMS de test s'affiche directement sur l'écran « Code » (développement uniquement).

## Architecture (offre gratuite Firebase)

- **Firebase (Spark, gratuit)** : Auth (téléphone), Firestore (temps réel), Hosting, FCM.
- **API `backend/` (FastAPI)** : remplace les Cloud Functions et Storage, qui exigent l'offre Blaze.
  Attribution des courses, code de livraison, identification IA (Gemini), notifications, photos et audios
  (stockés dans Firestore, ≤ 400 Ko par fichier). Mêmes noms d'appels que les anciennes Functions.
- `functions/` est conservé pour un éventuel passage à Blaze, mais n'est plus déployé.

### Déployer l'API sur Render (gratuit)

1. render.com → New → Blueprint → dépôt GitHub : `render.yaml` crée le service `piecevite-api`.
2. Variables du service : `FIREBASE_SERVICE_ACCOUNT` (contenu JSON du compte de service), `GEMINI_API_KEY`, `TASK_SECRET` (chaîne aléatoire).
3. GitHub → Settings → Variables : `API_URL` = URL Render ; Secrets : `TASK_SECRET` (même valeur).

## Scripts

| Script               | Rôle                                                               |
| -------------------- | ------------------------------------------------------------------ |
| `npm run ci`         | lint + types + format + build (ce que vérifie la CI)               |
| `npm run test:rules` | tests des règles Firestore (lance les émulateurs)                  |
| `npm run test:api`   | lint + tests de l'API (backend/)                                   |
| `npm run check:voix` | échoue s'il manque un enregistrement wolof (bloque le déploiement) |
| `npm run icons`      | régénère les icônes PWA                                            |
| `npm run format`     | formate le code (Prettier)                                         |

## Workflow Git

Une phase = une branche (`phase-N-nom`), fusionnée dans `main` en `--no-ff`, branche conservée.
Commits courts en anglais (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).

## CI/CD (GitHub Actions)

- `.github/workflows/ci.yml` : à chaque push — lint, types, format, build, tests des règles, Functions, voix (informatif).
- `.github/workflows/deploy.yml` : à chaque push sur `main` — `check:voix` (bloquant) puis `firebase deploy` sur **losoxlamaket**.

Secrets à créer dans le dépôt GitHub (Settings → Secrets → Actions) :

- `FIREBASE_SERVICE_ACCOUNT` : JSON d'un compte de service (console Firebase → Paramètres → Comptes de service).
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` : console Firebase → Paramètres du projet → Vos applications → Web.
- `VITE_FIREBASE_VAPID_KEY` : console Firebase → Paramètres → Cloud Messaging → Certificats Web push (notifications).
- `TASK_SECRET` (secret) et `API_URL` (variable) : tâche planifiée `.github/workflows/tasks.yml` (expiration des demandes).
- `GEMINI_API_KEY` : variable de l'API sur Render (jamais dans le dépôt).
