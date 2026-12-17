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

    from app.governance.audit import read_events, verify_chain

    database = str(tmp_path / "audit.sqlite3")
    assert verify_chain(path=database)
    assert [event["event_type"] for event in read_events(path=database)] == [
        "governance.action.completed",
        "governance.action.authorized",
    ]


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



def test_repository_executor_refuses_to_run_when_audit_storage_is_unavailable(
    monkeypatch,
) -> None:
    from app.api.routes import repository

    called = []
    monkeypatch.setattr(
        repository,
        "create_draft_pull_request",
        lambda **kwargs: called.append(kwargs) or {"number": 99},
    )
    monkeypatch.setenv("SILENT_OWNER_TOKEN", "owner-test-token")
    monkeypatch.setenv("SILENT_AUDIT_BACKEND", "supabase")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)
    monkeypatch.delenv("SILENT_AUDIT_API_SECRET", raising=False)
    client = TestClient(app)

    response = client.post(
        "/api/v1/admin/repository/pull-requests",
        json={
            "title": "Must not run",
            "summary": "Audit is unavailable, so the PR operation must not start.",
            "files": [
                {
                    "path": "backend/app/research/example.py",
                    "content": "VALUE = 1\\n",
                }
            ],
        },
        headers={"Authorization": "Bearer owner-test-token"},
    )

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "governance_audit_unavailable"
    assert called == []
