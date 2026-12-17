from datetime import UTC, datetime, timedelta

from app.logic.code import amount_to_collect, generate_code, hash_code, verify_code
from app.logic.messages import build_message, money
from app.logic.normalize import CatalogModel, normalize_result, parse_image
from app.logic.rules import (
    COURIER_TIMEOUT_SECONDS,
    COURIER_WAIT_SECONDS,
    MAX_CODE_ATTEMPTS,
    PRESENCE_WINDOW_SECONDS,
    can_carry,
    is_present,
    is_valid_stars,
    next_rating,
    tick_action,
)
from app.logic.stats import compute_stats
from app.logic.status import is_expired

MODELS = {
    "iphone-xr": CatalogModel("iphone-xr", "iphone", "iPhone XR", 2018, "single", ["screen", "battery"]),
    "iphone-11": CatalogModel("iphone-11", "iphone", "iPhone 11", 2019, "square2", []),
}
PARTS = {"screen", "battery", "charging_port", "back_glass"}


def test_code_roundtrip():
    for _ in range(50):
        c = generate_code()
        assert len(c) == 4 and c.isdigit()
        assert verify_code(c, "course1", hash_code(c, "course1"))
    h = hash_code("1234", "course1")
    assert not verify_code("1235", "course1", h)
    assert not verify_code("1234", "course2", h)
    assert not verify_code("12a4", "course1", h)
    assert not verify_code("1234", "course1", None)


def test_amount():
    assert amount_to_collect(15000, 500) == 15500
    assert amount_to_collect(999.6, 0) == 1000


def test_courier_rules():
    assert can_carry(0, 10_000, 50_000)
    assert not can_carry(0, 60_000, 50_000)
    assert can_carry(5, 60_000, 50_000)
    assert next_rating(None, None, 5) == (5, 1)
    assert next_rating(4, 1, 5) == (4.5, 2)
    assert is_valid_stars(3) and not is_valid_stars(0) and not is_valid_stars(6) and not is_valid_stars(True) and not is_valid_stars(2.5)
    assert MAX_CODE_ATTEMPTS == 5


def test_expiry():
    assert is_expired("envoyee", 0, 20 * 60_000, 20)
    assert not is_expired("envoyee", 0, 19 * 60_000, 20)
    assert not is_expired("offres_recues", 0, 10**9, 20)


def test_normalize_keeps_known_models_sorted():
    raw = {
        "candidates": [
            {"modelId": "iphone-11", "confidence": 0.2},
            {"modelId": "nope", "confidence": 0.9},
            {"modelId": "iphone-xr", "confidence": 1.7},
            {"modelId": "iphone-xr", "confidence": 0.1},
        ],
        "part": "screen",
        "clues": ["  bloc caméra  ", 3, ""],
    }
    r = normalize_result(raw, MODELS, PARTS)
    assert [c["modelId"] for c in r["candidates"]] == ["iphone-xr", "iphone-11"]
    assert r["candidates"][0]["confidence"] == 1
    assert r["part"] == "screen" and r["clues"] == ["bloc caméra"]
    assert r["commonParts"] == ["screen", "battery"] and r["unknown"] is False


def test_normalize_garbage():
    r = normalize_result("n'importe quoi", MODELS, PARTS)
    assert r["unknown"] and r["candidates"] == [] and r["part"] is None
    assert r["commonParts"] == ["screen", "battery", "charging_port"]


def test_parse_image():
    b64 = "A" * 200
    assert parse_image({"image": f"data:image/png;base64,{b64}", "mimeType": "image/png"}) == (b64, "image/png")
    assert parse_image({"image": b64, "mimeType": "text/html"}) == (b64, "image/jpeg")
    assert parse_image({"image": "abc"}) is None
    assert parse_image({"image": "A" * 400_001}) is None
    assert parse_image({"image": "<script>" * 30}) is None


def test_messages():
    assert money(15500) == "15 500 F"
    m = build_message("offer", {"requestId": "r1", "sellerName": "Fall", "price": 15000, "place": "32"})
    assert m["url"] == "/demandes/r1" and "Fall" in m["body"] and money(15000) in m["title"]
    n = build_message(
        "newRequest", {"partId": "screen", "modelName": "iPhone XR", "place": "14", "requestId": "r", "repairerName": "Idy", "quality": "original"}
    )
    assert n["title"] == "🔔 Nouvelle demande : Écran · iPhone XR"
    assert "🔧 Idy · Place 14" in n["body"] and "Original" in n["body"] and n["url"] == "/vente/r"
    assert n["actions"][1]["action"] == "open"


def test_stats():
    day = 86_400_000
    now = 10 * day + 3_600_000
    reqs = [
        {"createdAt": now - 1000, "firstOfferAt": now - 1000 + 60_000, "status": "cloturee"},
        {"createdAt": now - day, "firstOfferAt": None, "status": "expiree"},
    ]
    courses = [{"createdAt": now - 1000, "deliveredAt": now - 1000 + 120_000, "courierUid": "c1", "courierName": "Modou", "fee": 500, "status": "cloturee"}]
    s = compute_stats(reqs, courses, 7, now)
    assert len(s["days"]) == 7 and s["days"][-1]["requests"] == 1 and s["days"][-2]["requests"] == 1
    assert s["requestToOffer"]["median"] == 1 and s["acceptToDelivery"]["mean"] == 2
    assert s["noOfferRate"] == 50
    assert s["couriers"] == [{"uid": "c1", "name": "Modou", "deliveries": 1, "earned": 500}]


def test_pick_flash_model():
    from app.services.gemini import pick_flash_model

    names = [
        "models/gemini-2.5-flash",
        "models/gemini-3.5-flash",
        "models/gemini-3.5-flash-lite",
        "models/gemini-3.8-flash-preview",
        "models/gemini-3.1-flash-live-preview",
        "models/gemini-3.6-flash",
        "models/gemini-3.6-pro",
    ]
    assert pick_flash_model(names) == "gemini-3.6-flash"
    from app.services.gemini import rank_flash_models

    # Surchargé ? on passe au Flash précédent, puis aux « lite » (plus libres sur l'offre gratuite).
    assert rank_flash_models(names) == ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"]
    assert pick_flash_model(["models/gemini-3-flash"]) == "gemini-3-flash"
    assert pick_flash_model(["models/gemini-3.6-pro"]) is None


def test_tick_action():
    t0 = datetime(2026, 12, 14, 10, 0, tzinfo=UTC)
    at = lambda s: t0 + timedelta(seconds=s)
    # Le boutiquier n'a pas choisi : rien avant 60 s, coursiers alertés ensuite.
    assert tick_action("a_choisir", t0, None, None, at(59)) is None
    assert tick_action("a_choisir", t0, None, None, at(COURIER_WAIT_SECONDS)) == "open"
    # Course ouverte sans preneur : relance à 60 s, puis à 120 s elle sort de la file des coursiers.
    assert tick_action("ouverte", t0, at(10), None, at(69)) is None
    assert tick_action("ouverte", t0, at(10), None, at(70)) == "remind"
    assert tick_action("ouverte", t0, at(10), at(70), at(100)) is None
    assert tick_action("ouverte", t0, at(10), at(70), at(130)) == "expire"
    # Prise, livrée ou livrée par le boutiquier : plus rien à faire.
    for status in ("prise", "piece_recuperee", "livree", "cloturee"):
        assert tick_action(status, t0, at(1), None, at(600)) is None
    assert tick_action("a_choisir", None, None, None, at(600)) is None


def test_delivery_messages():
    assert build_message("chooseDelivery", {"partId": "screen", "modelName": "iPhone XR", "courseId": "c"})["url"] == "/"
    assert build_message("chooseDelivery", {"partId": "screen", "modelName": "iPhone XR", "courseId": "c", "requestId": "r"})["url"] == "/vente/r"
    assert build_message("sellerDelivering", {"requestId": "r", "sellerName": "Fall", "place": "14", "courseId": "c"})["url"] == "/demandes/r"
    assert "iPhone XR" in build_message("noCourier", {"place": "14", "courseId": "c", "modelName": "iPhone XR"})["body"]


def test_course_message_match_style():
    m = build_message(
        "course",
        {
            "courseId": "c1",
            "fee": 200,
            "place": "52",
            "dropoff": "14",
            "sellerName": "Fall",
            "repairerName": "Idy",
            "partId": "screen",
            "modelName": "iPhone XR",
            "amount": 8200,
        },
    )
    assert m["title"] == "🛵 Nouvelle course · +200 F"
    assert m["body"].splitlines()[0] == "🏪 Fall · Place 52 ➜ 🔧 Idy · Place 14"
    assert money(8200) in m["body"] and m["courseId"] == "c1"
    assert [a["action"] for a in m["actions"]] == ["take", "open"]


def test_is_present():
    now = datetime(2026, 12, 14, 10, 0, tzinfo=UTC)
    assert is_present(now - timedelta(seconds=30), now)
    assert is_present(now - timedelta(seconds=PRESENCE_WINDOW_SECONDS), now)
    assert not is_present(now - timedelta(seconds=PRESENCE_WINDOW_SECONDS + 1), now)
    # Jamais vu (ancienne version, appli fermée) : absent.
    assert not is_present(None, now)


def test_choose_delivery_message_no_courier():
    assert "Aucun coursier" in build_message("chooseDelivery", {"courseId": "c", "partId": "screen", "modelName": "iPhone XR", "noCourier": True})["body"]
    assert "On cherche un coursier" in build_message("chooseDelivery", {"courseId": "c", "partId": "screen", "modelName": "iPhone XR"})["body"]


def test_tick_expire_after_timeout():
    t0 = datetime(2026, 12, 14, 10, 0, tzinfo=UTC)
    at = lambda s: t0 + timedelta(seconds=s)
    # 60 s : relance ; 120 s : la course sort de la file (« coursier pas disponible »).
    assert tick_action("ouverte", t0, t0, None, at(COURIER_WAIT_SECONDS)) == "remind"
    assert tick_action("ouverte", t0, t0, at(60), at(90)) is None
    assert tick_action("ouverte", t0, t0, at(60), at(COURIER_TIMEOUT_SECONDS)) == "expire"
    assert tick_action("sans_coursier", t0, t0, at(60), at(500)) is None


def test_course_push_is_detailed():
    from app.logic.messages import build_message

    m = build_message("course", {"courseId": "c1", "fee": 500, "place": "52", "dropoff": "12", "partId": "battery", "modelName": "iPhone XS Max"})
    assert m["title"] == "🛵 Nouvelle course · +500 F"
    assert m["body"].splitlines()[:2] == ["🏪 Place 52 ➜ 🔧 Place 12", "📦 Batterie · iPhone XS Max"]
    assert m["tag"] == "course-c1"


def test_admin_login_requires_listed_email_and_password():
    from app.logic.admin_access import is_admin_login

    ok = {"email": "Boss@Mail.com", "firebase": {"sign_in_provider": "password"}}
    assert is_admin_login(ok, {"boss@mail.com"})
    assert not is_admin_login(ok, set())
    assert not is_admin_login({**ok, "email": "autre@mail.com"}, {"boss@mail.com"})
    assert not is_admin_login({"email": "boss@mail.com", "firebase": {"sign_in_provider": "phone"}}, {"boss@mail.com"})
    assert not is_admin_login({"firebase": {"sign_in_provider": "password"}}, {"boss@mail.com"})


def test_pin_hash_and_verify():
    from app.logic.pin import hash_pin, is_valid_phone, is_valid_pin, verify_pin

    assert is_valid_pin("0427") and not is_valid_pin("123") and not is_valid_pin("12345") and not is_valid_pin("12a4") and not is_valid_pin(1234)
    assert is_valid_phone("+221771234567") and not is_valid_phone("771234567") and not is_valid_phone("+22177123456")
    stored = hash_pin("0427")
    assert "0427" not in str(stored)  # jamais en clair
    assert verify_pin("0427", stored)
    assert not verify_pin("0428", stored)
    assert not verify_pin("0427", {})
    assert hash_pin("0427")["salt"] != stored["salt"]  # sel différent à chaque fois


def test_part_names_from_catalog():
    from app.logic import messages

    try:
        messages.use_part_names(lambda: {"lens": "Lentille caméra", "screen": "Écran OLED"})
        assert messages.part("lens") == "Lentille caméra"
        assert messages.part("screen") == "Écran OLED"
        assert messages.part("battery") == "Batterie"

        def broken() -> dict[str, str]:
            raise RuntimeError("hors ligne")

        messages.use_part_names(broken)
        assert messages.part("screen") == "Écran"
    finally:
        messages._part_names = None


def test_guess_outside_catalog():
    r = normalize_result(
        {"candidates": [], "part": None, "clues": ["bloc rond"], "guess": {"brand": "Nokia", "name": "  Nokia   G21 ", "year": 2022}},
        MODELS,
        PARTS,
    )
    assert r["guess"] == {"brand": "Nokia", "name": "Nokia G21", "year": 2022, "confidence": 0.5}
    assert r["unknown"] is False and r["candidates"] == []
    r = normalize_result({"candidates": [], "guess": {"brand": "X", "name": "", "year": 1990}}, MODELS, PARTS)
    assert r["guess"] is None and r["unknown"] is True


def test_gemini_falls_back_when_overloaded(monkeypatch):
    """503 sur le premier modèle, délai dépassé sur le 2e : le 3e répond, et sera essayé en premier ensuite."""
    from google import genai
    from google.genai import errors as genai_errors

    from app.services import gemini

    calls: list[str] = []

    class FakeModels:
        def list(self):
            return [
                type("M", (), {"name": f"models/{n}", "supported_actions": ["generateContent"]})
                for n in ("gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite")
            ]

        def generate_content(self, model, contents, config):
            calls.append(model)
            if model == "gemini-3.6-flash":
                raise genai_errors.ServerError(503, {"error": {"code": 503, "status": "UNAVAILABLE", "message": "overloaded"}})
            if model == "gemini-3.5-flash":
                raise TimeoutError("lent")
            return type("R", (), {"text": '{"candidates": [], "part": null, "clues": []}'})()

    class FakeClient:
        def __init__(self, **kw):
            assert kw["http_options"].retry_options.attempts == 1
            self.models = FakeModels()

    monkeypatch.setattr(genai, "Client", FakeClient)
    monkeypatch.setattr(gemini.time, "sleep", lambda s: None)
    monkeypatch.setattr(gemini, "_chain", None)
    monkeypatch.setattr(gemini.config, "GEMINI_API_KEY", "x")
    assert gemini.call_gemini("aGVsbG8=", "image/jpeg", "p") == {"candidates": [], "part": None, "clues": []}
    assert calls == ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]
    assert gemini.current_model() == "gemini-3.5-flash-lite"


def test_guess_confidence_and_facts():
    r = normalize_result(
        {
            "candidates": [],
            "guess": {"brand": "itel", "name": "itel A", "confidence": 0.2},
            "facts": [{"label": "Écran", "value": "6,6 pouces"}, {"label": "", "value": "x"}, "bad", *[{"label": "A", "value": "b"}] * 5],
        },
        MODELS,
        PARTS,
    )
    assert r["guess"]["confidence"] == 0.2
    assert r["facts"][0] == {"label": "Écran", "value": "6,6 pouces"} and len(r["facts"]) == 4
    assert normalize_result({"candidates": [], "facts": [{"label": "A", "value": "b"}]}, MODELS, PARTS)["facts"] == []


def test_vague_guess_is_unknown():
    g = {"brand": "Inconnue", "name": "Téléphone Android générique", "year": None, "confidence": 0.1}
    r = normalize_result({"candidates": [], "guess": g, "facts": [{"label": "Écran", "value": "6 pouces"}]}, MODELS, PARTS)
    assert r["guess"] is None and r["facts"] == [] and r["unknown"] is True


def test_direct_actions_on_notifications():
    m = build_message("newRequest", {"requestId": "r1", "partId": "screen", "modelName": "iPhone XR", "repairerName": "Idy", "place": "14"})
    assert [a["action"] for a in m["actions"]] == ["nostock", "open"] and m["requestId"] == "r1"
    m = build_message("offer", {"requestId": "r1", "offerId": "s1", "price": 8200, "sellerName": "Fall", "place": "52", "delivery": "courier"})
    assert [a["action"] for a in m["actions"]] == ["accept", "open"] and m["offerId"] == "s1"


def test_repairer_to_repairer_messages():
    base = {"requestId": "r1", "partId": "other", "partName": "Sensor Face ID", "modelName": "iPhone 16", "repairerName": "Idy", "place": "14"}
    m = build_message("newRequest", {**base, "audience": "repairers"})
    assert m["title"] == "🔧 Un réparateur cherche : Sensor Face ID · iPhone 16"
    assert build_message("newRequest", base)["title"].startswith("🔔 Nouvelle demande : Sensor Face ID")
    o = build_message("offer", {**base, "price": 15000, "sellerName": "Moussa", "delivery": "seller", "fromRepairer": True})
    assert "🔧 Moussa · Place 14" in o["body"] and "Le réparateur apporte" in o["body"]
    n = build_message("noStock", {**base, "sellerName": None, "fromRepairer": True})
    assert "un réparateur" in n["title"] and "autres réparateurs" in n["body"]
    assert build_message("newRequest", {**base, "partName": None})["title"].startswith("🔔 Nouvelle demande : Pièce · iPhone 16")


def test_peer_requests_wait_five_minutes():
    from app import config

    assert config.expiry_minutes({"audience": "repairers"}) == 5
    assert config.expiry_minutes({"audience": "sellers"}) == 3 and config.expiry_minutes({}) == 3
    m = build_message("newRequest", {"requestId": "r", "partId": "screen", "audience": "repairers"})
    assert "5 minutes" in m["body"]
    assert "3 minutes" in build_message("newRequest", {"requestId": "r", "partId": "screen"})["body"]
