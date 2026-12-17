import pytest
from fastapi import HTTPException

from app.governance.owner_auth import OwnerPrincipal, verify_owner_token


def test_owner_auth_fails_closed_when_secret_is_not_configured(monkeypatch) -> None:
    monkeypatch.delenv("SILENT_OWNER_TOKEN", raising=False)
    with pytest.raises(HTTPException) as error:
        verify_owner_token("some-token")
    assert error.value.status_code == 503


def test_owner_auth_rejects_missing_and_invalid_tokens(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_OWNER_TOKEN", "correct-secret")
    for token in (None, "", "incorrect-secret"):
        with pytest.raises(HTTPException) as error:
            verify_owner_token(token)
        assert error.value.status_code == 401


def test_owner_auth_accepts_exact_configured_token(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_OWNER_TOKEN", "correct-secret")
    assert verify_owner_token("correct-secret") == OwnerPrincipal(subject="owner")
