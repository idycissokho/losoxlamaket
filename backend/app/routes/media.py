"""Photos et audios, stockés dans Firestore (≤ 400 Ko par fichier, l'appli compresse avant envoi).
Remplace Firebase Storage, qui exige l'offre payante. Mêmes chemins et mêmes droits que storage.rules."""

import re
import time

from fastapi import APIRouter, Request, Response

from ..auth import require_uid
from ..errors import ApiError
from ..firebase import SERVER_TIMESTAMP, db

router = APIRouter()
KB = 1024
_SEG = r"[A-Za-z0-9_.-]{1,80}"


def _doc_id(path: str) -> str:
    return path.replace("/", "~")


def _is_admin(uid: str) -> bool:
    return (db.document(f"users/{uid}").get().to_dict() or {}).get("role") == "admin"


def _rule(path: str, uid: str, ctype: str) -> int:
    """Taille maximale autorisée pour ce chemin et cet utilisateur, sinon refus."""
    img, audio = ctype.startswith("image/"), ctype.startswith("audio/")
    if m := re.fullmatch(rf"avatars/({_SEG})", path):
        if m[1] == uid and img:
            return 200 * KB
    elif m := re.fullmatch(rf"audio/noms/({_SEG})", path):
        if m[1] == uid and audio:
            return 200 * KB
    elif m := re.fullmatch(rf"requests/({_SEG})/({_SEG})", path):
        if m[1] == uid:
            if m[2].endswith(".jpg") and ctype == "image/jpeg":
                return 200 * KB
            if "-voice" in m[2] and audio:
                return 400 * KB
    elif m := re.fullmatch(rf"offers/({_SEG})/({_SEG})", path):
        if m[1] == uid and audio:
            return 400 * KB
    elif re.fullmatch(rf"audio/wo/{_SEG}", path) and audio and _is_admin(uid):
        return 120 * KB
    elif re.fullmatch(rf"catalog/(models|parts)/{_SEG}", path) and ctype in ("image/webp", "image/jpeg") and _is_admin(uid):
        # Photos du catalogue (tableau de bord) : gardées par « Tout effacer », qui ne touche pas aux fichiers des admins.
        return 200 * KB
    raise ApiError("permission-denied", "Envoi refusé.")


@router.put("/api/media/{path:path}")
async def put_media(path: str, request: Request) -> dict:
    uid = require_uid(request)
    ctype = request.headers.get("content-type", "").split(";")[0].strip().lower()
    max_size = _rule(path, uid, ctype)
    body = await request.body()
    if not body or len(body) > max_size:
        raise ApiError("invalid-argument", f"Fichier vide ou trop lourd (≤ {max_size // KB} Ko).")
    version = int(time.time())
    db.document(f"media/{_doc_id(path)}").set(
        {"data": body, "contentType": ctype, "owner": uid, "size": len(body), "version": version, "updatedAt": SERVER_TIMESTAMP}
    )
    return {"path": path, "version": version}


@router.api_route("/media/{path:path}", methods=["GET", "HEAD"])
def get_media(path: str) -> Response:
    snap = db.document(f"media/{_doc_id(path)}").get()
    if not snap.exists:
        return Response(status_code=404, headers={"Cache-Control": "no-store"})
    d = snap.to_dict()
    # Les URL portent ?v=… : on peut les garder longtemps en cache sur le téléphone.
    return Response(content=d["data"], media_type=d.get("contentType") or "application/octet-stream", headers={"Cache-Control": "public, max-age=604800"})
