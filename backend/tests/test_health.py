from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_returns_minimal_status(monkeypatch) -> None:
    monkeypatch.delenv("SILENT_MODEL_API_KEY", raising=False)
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "silent-ai-api",
        "api_version": "v1",
        "model_configured": False,
    }
    assert "secret" not in response.text.lower()
    assert "provider" not in response.text.lower()


def test_readiness_reports_a_valid_audit_chain(monkeypatch) -> None:
    from app import main

    monkeypatch.setattr(main, "verify_chain", lambda: True)
    response = client.get("/ready")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ready",
        "audit_storage": "available",
        "audit_chain_valid": True,
    }


def test_readiness_fails_when_audit_store_is_unavailable(monkeypatch) -> None:
    from app import main

    def fail():
        raise OSError("database unavailable")

    monkeypatch.setattr(main, "verify_chain", fail)
    response = client.get("/ready")

    assert response.status_code == 503
    assert response.json()["detail"] == "Governance audit storage is unavailable."


def test_readiness_fails_on_a_tampered_chain(monkeypatch) -> None:
    from app import main

    monkeypatch.setattr(main, "verify_chain", lambda: False)
    response = client.get("/ready")

    assert response.status_code == 503
    assert response.json()["detail"] == "Governance audit integrity check failed."
