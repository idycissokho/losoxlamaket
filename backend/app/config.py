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

# Photos analysées par l'IA, par jour : par utilisateur (ou par téléphone sans compte), et par IP sans compte.
IDENTIFY_PER_DAY = int(os.environ.get("IDENTIFY_PER_DAY", "2"))
IDENTIFY_PER_IP_PER_DAY = int(os.environ.get("IDENTIFY_PER_IP_PER_DAY", "40"))

DEFAULT_COURSE_FEE = int(os.environ.get("DEFAULT_COURSE_FEE", "200"))
NEW_COURIER_CAP = int(os.environ.get("NEW_COURIER_CAP", "50000"))
# Sans aucune offre au bout de 3 min, la demande expire (décision du porteur, déc. 2026).
REQUEST_EXPIRY_MINUTES = int(os.environ.get("REQUEST_EXPIRY_MINUTES", "3"))
# Demande aux réparateurs : 5 min (décision du porteur, déc. 2026), le temps de fouiller ses téléphones démontés.
PEER_REQUEST_EXPIRY_MINUTES = int(os.environ.get("PEER_REQUEST_EXPIRY_MINUTES", "5"))


def expiry_minutes(request: dict) -> int:
    """Délai avant expiration d'une demande sans offre : 5 min aux réparateurs, 3 min aux boutiquiers."""
    return PEER_REQUEST_EXPIRY_MINUTES if request.get("audience") == "repairers" else REQUEST_EXPIRY_MINUTES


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
