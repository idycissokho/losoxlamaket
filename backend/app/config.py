"""Réglages lus dans l'environnement (jamais de secret dans le code)."""

import os

PROJECT_ID = os.environ.get("FIREBASE_PROJECT_ID", "demo-piecevite")
# Émulateurs Firebase en développement (même variables que les outils Google).
USE_EMULATORS = bool(os.environ.get("FIRESTORE_EMULATOR_HOST"))
# Compte de service JSON (contenu, pas un chemin) : console Firebase → Paramètres → Comptes de service.
SERVICE_ACCOUNT_JSON = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "")

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
# « auto » : le plus récent modèle Flash disponible pour la clé (les anciens sont retirés par Google).
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "auto")

DEFAULT_COURSE_FEE = int(os.environ.get("DEFAULT_COURSE_FEE", "200"))
NEW_COURIER_CAP = int(os.environ.get("NEW_COURIER_CAP", "50000"))
# Sans aucune offre au bout de 3 min, la demande expire (décision du porteur, déc. 2026).
REQUEST_EXPIRY_MINUTES = int(os.environ.get("REQUEST_EXPIRY_MINUTES", "3"))

# Phase de test (décision du porteur, déc. 2026) : pas de SMS, le même code pour tous les numéros.
# Vide = vraie connexion par SMS. Coupable aussi sans redéployer : config/app.testLogin = false.
TEST_LOGIN_CODE = os.environ.get("TEST_LOGIN_CODE", "123456")

# Tableau de bord : seules ces adresses e-mail (séparées par des virgules) ouvrent l'admin, avec un mot de
# passe (décision du porteur, déc. 2026 : pas de numéro de téléphone pour l'admin). Comptes créés dans la
# console Firebase → Authentication. Vide = personne.
ADMIN_EMAILS = {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()}

# Secret partagé avec la tâche planifiée (GitHub Actions) qui appelle /tasks/expire.
TASK_SECRET = os.environ.get("TASK_SECRET", "")

# Origines autorisées (site Firebase Hosting + développement local).
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "CORS_ORIGINS",
        "https://losoxlamaket.web.app,https://losoxlamaket.firebaseapp.com,http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if o.strip()
]
