"""Contenu des notifications push (CLAUDE.md §10.4), en français et détaillé (décision du porteur, déc. 2026) :
comme une notification de match, la première ligne dit qui ➜ qui, les suivantes le détail (pièce, prix, délai).
`actions` : boutons sous la notification (Chrome Android, 2 au plus), lus par public/sw.js."""

from collections.abc import Callable

PART = {
    "screen": "Écran",
    "battery": "Batterie",
    "charging_port": "Connecteur de charge",
    "microphone": "Micro",
    "speaker": "Haut-parleur",
    "front_camera": "Caméra avant",
    "back_camera": "Caméra arrière",
    "flex": "Nappe",
    "back_glass": "Vitre arrière",
    "button": "Bouton",
    "other": "Pièce",
}

QUALITY = {"original": "Original", "copy": "Copie", "copie": "Copie", "any": "Peu importe"}

VIBRATE = {
    "newRequest": [200, 100, 200, 100, 200],
    "offer": [120, 60, 120],
    "noStock": [80, 60, 80],
    "course": [300, 120, 300],
    "courierComing": [120, 60, 120],
    "piecePicked": [120, 60, 120],
    "delivered": [80, 50, 80, 50, 200],
    "paid": [80, 50, 200],
    "chooseDelivery": [300, 120, 300],
    "noCourier": [200, 100, 200, 100, 200],
    "courierUnavailable": [400, 150, 400, 150, 400],
    "deliverNow": [300, 120, 300],
    "sellerDelivering": [120, 60, 120],
    "courierLeft": [300, 120, 300],
    "pushTest": [100, 50, 100],
}


def money(n: float | None) -> str:
    return f"{round(n or 0):,} F".replace(",", "\u202f")


# Noms modifiés ou ajoutés dans le tableau de bord (Firestore `parts`), branchés au démarrage par main.py.
# Les tests n'en ont pas : les noms ci-dessus suffisent.
_part_names: Callable[[], dict[str, str]] | None = None


def use_part_names(provider: Callable[[], dict[str, str]]) -> None:
    global _part_names
    _part_names = provider


def part(pid: object) -> str:
    key = str(pid)
    if _part_names:
        try:
            name = _part_names().get(key)
        except Exception:  # noqa: BLE001  catalogue injoignable : un nom par défaut vaut mieux qu'une notification perdue
            name = None
        if name:
            return name
    return PART.get(key, key)


def _what(d: dict) -> str:
    """« Écran · iPhone XR » (ce qui est connu). Pièce hors catalogue (« Autre pièce ») : le nom tapé."""
    name = str(d.get("partName") or "").strip() or (part(d.get("partId")) if d.get("partId") else "")
    return " · ".join(x for x in (name, str(d.get("modelName") or "")) if x)


def _who(icon: str, name: object, place: object) -> str:
    bits = [str(name)] if name else []
    if place:
        bits.append(f"Place {place}")
    return f"{icon} {' · '.join(bits)}" if bits else ""


def _lines(*lines: str) -> str:
    return "\n".join(line for line in lines if line)


def _msg(kind: str, title: str, body: str, url: str, tag: str, actions: list[dict] | None = None, **extra) -> dict:
    m = {"kind": kind, "title": title, "body": body, "url": url, "tag": tag, **extra}
    if actions:
        m["actions"] = actions
    return m


OPEN = lambda title: {"action": "open", "title": title}


def build_message(kind: str, d: dict) -> dict:
    request_url = f"/demandes/{d.get('requestId')}"
    course_tag = f"course-{d.get('courseId')}"
    what = _what(d)
    # Une même alerte part au boutiquier et au réparateur : l'adresse dit à qui on parle.
    to_repairer = str(d.get("url") or "").startswith("/demandes/")

    if kind == "newRequest":
        quality = QUALITY.get(str(d.get("quality") or ""), "")
        # Demande d'un réparateur à ses collègues (décision du porteur, déc. 2026).
        peers = d.get("audience") == "repairers"
        return _msg(
            kind,
            f"🔧 Un réparateur cherche : {what}" if peers else f"🔔 Nouvelle demande : {what}",
            _lines(
                _who("🔧", d.get("repairerName"), d.get("place")),
                f"★ Qualité : {quality}" if quality else "",
                f"⏱ Répondez vite : {5 if peers else 3} minutes",
            ),
            f"/vente/{d.get('requestId')}",
            f"req-{d.get('requestId')}",
            # Comme « Prendre » du coursier : « Pas en stock » répond sans rien taper ; le prix se met dans l'appli.
            [{"action": "nostock", "title": "❌ Pas en stock"}, OPEN("💬 Répondre")],
            requestId=str(d.get("requestId") or ""),
        )
    if kind == "offer":
        delivery = d.get("delivery")
        return _msg(
            kind,
            f"✅ Prix reçu : {money(d.get('price'))}",
            _lines(
                _who("🔧" if d.get("fromRepairer") else "🏪", d.get("sellerName"), d.get("place")),
                what,
                "🛵 Livré par un coursier (frais compris)"
                if delivery == "courier"
                else ("🏃 Le réparateur apporte la pièce" if d.get("fromRepairer") else "🏃 Le boutiquier apporte la pièce")
                if delivery == "seller"
                else "",
                "💵 Paiement à la livraison",
            ),
            request_url,
            f"offer-{d.get('requestId')}",
            # « Accepter » : paiement à la livraison, comme le bouton « À la livraison » de l'appli.
            [{"action": "accept", "title": "✅ Accepter"}, OPEN("👀 Voir")],
            requestId=str(d.get("requestId") or ""),
            offerId=str(d.get("offerId") or ""),
        )
    if kind == "noStock":
        return _msg(
            kind,
            f"❌ Pas en stock chez {d.get('sellerName') or ('un réparateur' if d.get('fromRepairer') else 'une boutique')}",
            _lines(what, "Les autres réparateurs peuvent encore répondre." if d.get("fromRepairer") else "Les autres boutiques peuvent encore répondre."),
            request_url,
            f"offer-{d.get('requestId')}",
        )
    if kind == "chooseDelivery":
        return _msg(
            kind,
            f"💰 Prix accepté : {what}",
            _lines("🛵 Aucun coursier en ligne", "🏃 Apportez la pièce vous-même")
            if d.get("noCourier")
            else _lines("🛵 On cherche un coursier", "📦 Préparez la pièce"),
            f"/vente/{d['requestId']}" if d.get("requestId") else "/",
            course_tag,
            [OPEN("📦 Ouvrir")],
        )
    if kind == "courierUnavailable":
        return _msg(
            kind,
            "🛵 Aucun coursier disponible",
            _lines(what, "Personne n'a pris la course en 2 minutes.", "" if to_repairer else "🏃 Livrez vous-même ou relancez « Coursier »"),
            d.get("url") or "/",
            course_tag,
            [OPEN("Ouvrir")],
        )
    if kind == "noCourier":
        return _msg(
            kind,
            "⏳ Pas encore de coursier",
            _lines(what, "On relance les coursiers…"),
            d.get("url") or "/",
            course_tag,
        )
    if kind == "deliverNow":
        return _msg(
            kind,
            f"✅ Prix accepté : {what}",
            _lines(f"🏃 Apportez la pièce ➜ {_who('🔧', d.get('repairerName'), d.get('place'))}", "💵 Encaissez à la livraison"),
            "/",
            course_tag,
            [OPEN("📦 Ouvrir")],
        )
    if kind == "sellerDelivering":
        return _msg(
            kind,
            f"🏃 {d.get('sellerName') or 'Le boutiquier'} vous apporte la pièce",
            _lines(_who("🏪", "Départ", d.get("place")), what, f"💵 À payer : {money(d.get('amount'))}" if d.get("amount") else ""),
            request_url,
            course_tag,
        )
    if kind == "pushTest":
        return _msg(kind, "✅ Notifications activées", "PièceVite vous préviendra ici, même quand l'appli est fermée.", "/", "push-test")
    if kind == "courierLeft":
        return _msg(
            kind,
            "↩ Le coursier a abandonné la course",
            _lines(what, "La course repart aux autres coursiers."),
            d.get("url") or "/",
            course_tag,
        )
    if kind == "course":
        route = " ➜ ".join(x for x in (_who("🏪", d.get("sellerName"), d.get("place")), _who("🔧", d.get("repairerName"), d.get("dropoff"))) if x)
        return _msg(
            kind,
            f"🛵 Nouvelle course · +{money(d.get('fee'))}",
            _lines(
                route,
                f"📦 {what}" if what else "",
                f"💵 À encaisser : {money(d.get('amount'))}" if d.get("amount") else "",
                "⏱ 2 minutes pour la prendre",
            ),
            "/",
            course_tag,
            [{"action": "take", "title": "✅ Prendre"}, OPEN("👀 Voir")],
            courseId=str(d.get("courseId") or ""),
        )
    if kind == "courierComing":
        name = d.get("courierName") or "Un coursier"
        return _msg(
            kind,
            f"🛵 {name} a pris la course",
            _lines(what, "Il va chercher la pièce, puis vous l'apporte." if to_repairer else f"Il vient chercher la pièce · Place {d.get('place')}"),
            str(d.get("url") or "/"),
            course_tag,
        )
    if kind == "piecePicked":
        return _msg(
            kind,
            "📦 Pièce récupérée : le coursier arrive",
            _lines(what, f"🔧 Livraison à la Place {d.get('place')}", "🔢 Préparez votre code"),
            request_url,
            course_tag,
        )
    if kind == "delivered":
        return _msg(
            kind,
            f"✅ Pièce livrée : {what}",
            f"💵 Payé : {money(d.get('amount'))}" if to_repairer else f"💵 Le coursier vous apporte {money(d.get('amount'))}",
            str(d.get("url") or "/"),
            course_tag,
        )
    if kind == "paid":
        return _msg(kind, "💰 Course terminée", _lines(what, f"Argent remis au boutiquier · +{money(d.get('amount'))} gagnés"), "/", course_tag)
    raise ValueError(kind)
