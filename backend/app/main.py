"""API PièceVite (FastAPI). Remplace les Cloud Functions pour rester sur l'offre gratuite de Firebase.
Toute logique d'attribution, de code ou d'appel IA passe ici (CLAUDE.md §10.3, §15)."""

import hmac
import logging
from concurrent.futures import ThreadPoolExecutor

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from . import config
from .auth import optional_uid
from .errors import ApiError
from .logic.messages import use_part_names
from .routes import CALLABLES, admin, courses, identify, media, pin_login, requests, wipe  # noqa: F401  (enregistrement des appels)
from .routes.courses import sweep_courses
from .routes.requests import expire_requests
from .services.catalog import part_names
from .services.events import record

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
log = logging.getLogger("piecevite")

app = FastAPI(title="PièceVite API", docs_url="/docs" if config.USE_EMULATORS else None, redoc_url=None)
use_part_names(part_names)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["GET", "HEAD", "POST", "PUT"],
    allow_headers=["authorization", "content-type"],
    max_age=86400,
)
app.include_router(media.router)


@app.exception_handler(ApiError)
async def api_error(_: Request, e: ApiError) -> JSONResponse:
    return JSONResponse({"error": {"status": e.status, "message": e.message}}, status_code=e.http)


@app.exception_handler(Exception)
async def unexpected(_: Request, e: Exception) -> JSONResponse:
    log.exception("erreur inattendue")
    return JSONResponse({"error": {"status": "internal", "message": "Erreur serveur."}}, status_code=500)


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True}


@app.post("/api/{name}")
async def call(name: str, request: Request) -> JSONResponse:
    handler = CALLABLES.get(name)
    if not handler:
        raise ApiError("not-found", "Appel inconnu.")
    try:
        body = await request.json()
    except ValueError:  # corps vide ou JSON invalide
        body = {}
    data = body.get("data", body) if isinstance(body, dict) else {}
    data = data if isinstance(data, dict) else {}
    # Le SDK Firestore est synchrone : on l'exécute hors de la boucle d'événements.
    try:
        result = await run_in_threadpool(handler, request, data)
    except ApiError as e:
        _journal(name, request, data, error=e.status)
        raise
    _journal(name, request, data, result=result)
    return JSONResponse({"result": result})


# Fils à part pour le journal : il ne prend jamais la place des actions (attribution, offres…).
_journal_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="journal")


def _journal(name: str, request: Request, data: dict, result=None, error: str | None = None) -> None:
    """Journal du tableau de bord, en arrière-plan : la réponse part sans l'attendre."""

    def run() -> None:
        try:
            uid = optional_uid(request)
        except ApiError:
            uid = None
        record(name, uid, data, result, error)

    _journal_pool.submit(run)


@app.post("/tasks/expire")
async def task_expire(request: Request) -> dict:
    """Appelé toutes les 10 min par GitHub Actions (remplace la tâche planifiée Cloud Functions)."""
    secret = request.headers.get("x-task-secret", "")
    if not config.TASK_SECRET or not hmac.compare_digest(secret, config.TASK_SECRET):
        raise ApiError("permission-denied", "Non autorisé.")
    expired = await run_in_threadpool(expire_requests)
    swept = await run_in_threadpool(sweep_courses)
    return {**expired, **swept}
