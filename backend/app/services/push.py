"""Notifications FCM aux appareils d'utilisateurs ; nettoie les jetons expirés.
Une notification ratée ne doit jamais casser le parcours : toutes les erreurs sont journalisées."""

import json
import logging

from firebase_admin import messaging

from .. import config
from ..firebase import db
from ..logic.messages import VIBRATE, build_message

log = logging.getLogger("piecevite.push")
DEAD = ("registration-token-not-registered", "invalid-registration-token", "invalid-argument", "NOT_FOUND", "UNREGISTERED")


def send_to_users(uids: list[str | None], kind: str, data: dict) -> int:
    try:
        unique = list(dict.fromkeys(u for u in uids if u))
        if not unique:
            return 0
        refs = [d for uid in unique for d in db.collection(f"users/{uid}/tokens").stream()]
        if not refs:
            return 0
        if config.USE_EMULATORS:
            log.info("[push] émulateur : %s → %d appareil(s), non envoyé", kind, len(refs))
            return 0
        msg = build_message(kind, data)
        # Message « data » uniquement : le service worker construit la notification (icône, vibration, lien).
        res = messaging.send_each_for_multicast(
            messaging.MulticastMessage(
                tokens=[d.id for d in refs],
                data={**{k: v if isinstance(v, str) else json.dumps(v, ensure_ascii=False) for k, v in msg.items()}, "vibrate": json.dumps(VIBRATE[kind])},
                webpush=messaging.WebpushConfig(headers={"Urgency": "high", "TTL": "600"}),
                android=messaging.AndroidConfig(priority="high", ttl=600),
            )
        )
        for r, ref in zip(res.responses, refs):
            if not r.success and any(code in str(getattr(r.exception, "code", "")) + str(r.exception) for code in DEAD):
                ref.reference.delete()
        return res.success_count
    except Exception:
        log.exception("[push] %s", kind)
        return 0


def users_where(*filters, online_only: bool = False) -> list[str]:
    """Utilisateurs qui correspondent aux filtres. online_only : sans ceux qui ont touché « Hors ligne »
    (champ `online` à False ; un profil sans ce champ compte comme en ligne)."""
    from google.cloud.firestore_v1.base_query import FieldFilter

    q = db.collection("users")
    for f in filters:
        q = q.where(filter=FieldFilter(*f))
    if not online_only:
        return [d.id for d in q.select([]).stream()]
    return [d.id for d in q.select(["online"]).stream() if d.to_dict().get("online") is not False]
