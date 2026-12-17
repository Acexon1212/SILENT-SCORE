from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_returns_minimal_status() -> None:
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
