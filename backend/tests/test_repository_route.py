from fastapi.testclient import TestClient

from app.main import app


def test_repository_executor_endpoint_requires_owner_authentication(monkeypatch, tmp_path) -> None:
    from app.api.routes import repository

    called = []
    monkeypatch.setattr(
        repository,
        "create_draft_pull_request",
        lambda **kwargs: called.append(kwargs)
        or {"number": 7, "url": "https://github.com/example/pr/7"},
    )
    monkeypatch.setenv("SILENT_OWNER_TOKEN", "owner-test-token")
    monkeypatch.setenv("SILENT_AUDIT_DB_PATH", str(tmp_path / "audit.sqlite3"))
    client = TestClient(app)
    payload = {
        "title": "Add a safe module",
        "summary": "An audited draft PR.",
        "files": [{"path": "backend/app/research/example.py", "content": "VALUE = 1\n"}],
    }

    denied = client.post("/api/v1/admin/repository/pull-requests", json=payload)
    assert denied.status_code == 401
    assert called == []

    allowed = client.post(
        "/api/v1/admin/repository/pull-requests",
        json=payload,
        headers={"Authorization": "Bearer owner-test-token"},
    )
    assert allowed.status_code == 200
    assert allowed.json()["status"] == "draft_pull_request_created"
    assert allowed.json()["number"] == 7
    assert len(called) == 1


def test_repository_endpoint_rejects_unknown_request_fields(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_OWNER_TOKEN", "owner-test-token")
    client = TestClient(app)
    response = client.post(
        "/api/v1/admin/repository/pull-requests",
        json={
            "title": "Bad",
            "summary": "Extra field should fail.",
            "files": [{"path": "backend/app/research/example.py", "content": "VALUE = 1\n"}],
            "execute_shell": "rm -rf /",
        },
        headers={"Authorization": "Bearer owner-test-token"},
    )
    assert response.status_code == 422
