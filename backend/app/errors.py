"""Erreurs au même format que les Cloud Functions « callable » : l'appli garde ses codes
(ex. « already-exists »), reçus en JSON { error: { status, message } }."""

HTTP = {
    "invalid-argument": 400,
    "failed-precondition": 400,
    "unauthenticated": 401,
    "permission-denied": 403,
    "not-found": 404,
    "already-exists": 409,
    "resource-exhausted": 429,
    "internal": 500,
    "unavailable": 503,
}


class ApiError(Exception):
    def __init__(self, status: str, message: str):
        super().__init__(message)
        self.status = status
        self.message = message
        self.http = HTTP.get(status, 500)
