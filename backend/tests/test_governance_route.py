from fastapi.testclient import TestClient

from app.main import app


def test_governance_audit_endpoint_requires_owner_authentication(monkeypatch, tmp_path) -> None:
    monkeypatch.delenv("SILENT_OWNER_TOKEN", raising=False)
    monkeypatch.setenv("SILENT_AUDIT_DB_PATH", str(tmp_path / "audit.sqlite3"))
    client = TestClient(app)

    unconfigured = client.get("/api/v1/admin/governance/audit")
    assert unconfigured.status_code == 503

    monkeypatch.setenv("SILENT_OWNER_TOKEN", "correct-secret")
    missing = client.get("/api/v1/admin/governance/audit")
    assert missing.status_code == 401

    invalid = client.get(
        "/api/v1/admin/governance/audit",
        headers={"Authorization": "Bearer incorrect-secret"},
    )
    assert invalid.status_code == 401

    valid = client.get(
        "/api/v1/admin/governance/audit",
        headers={"Authorization": "Bearer correct-secret"},
    )
    assert valid.status_code == 200
    assert valid.json() == {"events": []}


def test_governance_audit_verify_endpoint_is_owner_protected(monkeypatch) -> None:
    from app.api.routes import governance

    monkeypatch.setenv("SILENT_OWNER_TOKEN", "correct-secret")
    monkeypatch.setattr(governance, "verify_chain", lambda: True)
    client = TestClient(app)

    denied = client.get("/api/v1/admin/governance/audit/verify")
    assert denied.status_code == 401

    allowed = client.get(
        "/api/v1/admin/governance/audit/verify",
        headers={"Authorization": "Bearer correct-secret"},
    )
    assert allowed.status_code == 200
    assert allowed.json() == {"valid": True}
