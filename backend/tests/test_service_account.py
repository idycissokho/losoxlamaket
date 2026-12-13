import base64
import json

import pytest

from app.service_account import load_service_account

SA = {"type": "service_account", "project_id": "p", "private_key": "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n"}
RAW = json.dumps(SA)


def test_plain_and_quoted_json():
    assert load_service_account(RAW) == SA
    assert load_service_account(f"  '{RAW}'\n") == SA
    assert load_service_account(f'"{RAW}"') == SA


def test_base64_and_file(tmp_path):
    assert load_service_account(base64.b64encode(RAW.encode()).decode()) == SA
    f = tmp_path / "sa.json"
    f.write_text(RAW)
    assert load_service_account(str(f)) == SA


def test_invalid_never_leaks_the_value():
    with pytest.raises(RuntimeError) as e:
        load_service_account("losoxlamaket-firebase-adminsdk-secret.json")
    assert "adminsdk" not in str(e.value) and "commençant par « l »" in str(e.value)
