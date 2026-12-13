# PièceVite

PWA React + Vite + TypeScript + Firebase. Spécification complète : [CLAUDE.md](CLAUDE.md).

## Démarrer (développement, contre les émulateurs)

```bash
npm install
cp .env.example .env.local      # VITE_USE_EMULATORS=true
npm run emulators               # Auth, Firestore, Storage, Functions (UI : http://127.0.0.1:4000)
npm run seed                    # catalogue de base
npm run dev                     # http://localhost:5173
```

Le code SMS de test s'affiche dans l'UI des émulateurs (onglet Authentication).

## Scripts

| Script               | Rôle                                                               |
| -------------------- | ------------------------------------------------------------------ |
| `npm run ci`         | lint + types + format + build (ce que vérifie la CI)               |
| `npm run test:rules` | tests des règles Firestore (lance les émulateurs)                  |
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
- `GEMINI_API_KEY` : à placer en secret Functions (`firebase functions:secrets:set GEMINI_API_KEY --project prod`).
