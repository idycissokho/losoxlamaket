"""Firebase Admin : Firestore, vérification des jetons, FCM. Fonctionne sur l'offre gratuite (Spark)."""

import logging

import firebase_admin
from firebase_admin import credentials
from google.auth.credentials import AnonymousCredentials
from google.cloud import firestore

from . import config
from .service_account import load_service_account

log = logging.getLogger("piecevite")


if config.SERVICE_ACCOUNT_JSON:
    _cred = credentials.Certificate(load_service_account(config.SERVICE_ACCOUNT_JSON))
    app = firebase_admin.initialize_app(_cred, {"projectId": config.PROJECT_ID})
    db = firestore.Client(project=config.PROJECT_ID, credentials=_cred.get_credential())
elif config.USE_EMULATORS:
    app = firebase_admin.initialize_app(options={"projectId": config.PROJECT_ID})
    db = firestore.Client(project=config.PROJECT_ID, credentials=AnonymousCredentials())
else:
    # Identifiants par défaut de la machine (Cloud Run, gcloud…).
    app = firebase_admin.initialize_app(options={"projectId": config.PROJECT_ID})
    db = firestore.Client(project=config.PROJECT_ID)

SERVER_TIMESTAMP = firestore.SERVER_TIMESTAMP
DELETE_FIELD = firestore.DELETE_FIELD
Increment = firestore.Increment


def ms(value) -> int | None:
    """Horodatage Firestore → millisecondes."""
    return int(value.timestamp() * 1000) if hasattr(value, "timestamp") else None
