import pytest
from fastapi.testclient import TestClient

from app.api.routes.chat import get_provider
from app.main import app
from app.providers.openrouter import ProviderNotConfigured, ProviderUnavailable
from app.core.supabase_auth import AuthenticatedOwner, require_owner


client = TestClient(app)


@pytest.fixture(autouse=True)
def override_owner_auth():
    app.dependency_overrides[require_owner] = lambda: AuthenticatedOwner(user_id="test-owner", email="owner@example.com")
    yield
    app.dependency_overrides.clear()


class WorkingProvider:
    async def complete(self, messages):
        assert messages[-1].role == "user"
        return "I can help you examine that carefully."


class MissingKeyProvider:
    async def complete(self, messages):
        raise ProviderNotConfigured


class FailingProvider:
    async def complete(self, messages):
        raise ProviderUnavailable("upstream diagnostic must not leak")


class UnexpectedProvider:
    async def complete(self, messages):
        raise AssertionError("Identity questions must not be sent to the model provider")


def test_chat_route_returns_normalized_answer() -> None:
    app.dependency_overrides[get_provider] = lambda: WorkingProvider()
    try:
        response = client.post(
            "/api/v1/chat",
            json={"messages": [{"role": "user", "content": "Challenge my idea."}]},
        )
        assert response.status_code == 200
        assert response.json() == {"message": "I can help you examine that carefully."}
    finally:
        app.dependency_overrides.clear()


def test_chat_route_answers_owner_identity_without_calling_model() -> None:
    app.dependency_overrides[get_provider] = lambda: UnexpectedProvider()
    try:
        response = client.post(
            "/api/v1/chat",
            json={"messages": [{"role": "user", "content": "Who is your owner and creator?"}]},
        )
        assert response.status_code == 200
        answer = response.json()["message"]
        assert "SILENT AI" in answer
        assert "Azubuike Victor Obinna" in answer
        assert "language model provider" in answer
    finally:
        app.dependency_overrides.clear()


def test_chat_route_reports_missing_provider_without_secret_details() -> None:
    app.dependency_overrides[get_provider] = lambda: MissingKeyProvider()
    try:
        response = client.post(
            "/api/v1/chat",
            json={"messages": [{"role": "user", "content": "Hello"}]},
        )
        assert response.status_code == 503
        assert response.json()["detail"]["code"] == "model_not_configured"
        assert "key" not in response.text.lower()
    finally:
        app.dependency_overrides.clear()


def test_chat_route_redacts_upstream_errors() -> None:
    app.dependency_overrides[get_provider] = lambda: FailingProvider()
    try:
        response = client.post(
            "/api/v1/chat",
            json={"messages": [{"role": "user", "content": "Hello"}]},
        )
        assert response.status_code == 502
        assert "upstream diagnostic" not in response.text
    finally:
        app.dependency_overrides.clear()
