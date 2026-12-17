from __future__ import annotations

import os
from typing import Any

import httpx

from app.schemas.chat import ChatMessage


SYSTEM_INSTRUCTIONS = """You are SILENT AI, a careful and constructive assistant.
Be direct, thoughtful, and evidence-led. Challenge assumptions when evidence or logic
warrants it, explain disagreements respectfully, and offer practical alternatives.
Distinguish facts from inference and state uncertainty. Never claim to have browsed,
used a tool, remembered something, or completed an action unless that actually happened.
Do not reveal hidden reasoning; provide concise conclusions and useful explanations.
"""


class ProviderNotConfigured(Exception):
    """Raised when the server has no model credential configured."""


class ProviderUnavailable(Exception):
    """Raised when the upstream model cannot provide a valid response."""

    def __init__(self, message: str, *, diagnostic_code: str = "upstream_error", upstream_status: int | None = None):
        super().__init__(message)
        self.diagnostic_code = diagnostic_code
        self.upstream_status = upstream_status


class OpenRouterProvider:
    """OpenAI-compatible OpenRouter adapter; credentials remain server-side."""

    endpoint = "https://openrouter.ai/api/v1/chat/completions"

    def __init__(self) -> None:
        self.api_key = os.getenv("SILENT_MODEL_API_KEY", "").strip()
        self.model = os.getenv("SILENT_MODEL_ID", "openrouter/free").strip()
        self.timeout = httpx.Timeout(45.0, connect=10.0)

    async def complete(self, messages: list[ChatMessage]) -> str:
        if not self.api_key:
            raise ProviderNotConfigured

        payload: dict[str, Any] = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": SYSTEM_INSTRUCTIONS},
                *[{"role": item.role, "content": item.content} for item in messages],
            ],
            "max_tokens": 1200,
            "stream": False,
            "provider": {"data_collection": "deny"},
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://acexon1212.github.io/SILENT-SCORE/",
            "X-Title": "SILENT AI",
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(self.endpoint, headers=headers, json=payload)
                response.raise_for_status()
                data = response.json()
        except httpx.TimeoutException as exc:
            raise ProviderUnavailable("The model provider timed out", diagnostic_code="timeout") from exc
        except httpx.HTTPStatusError as exc:
            upstream_status = exc.response.status_code
            if upstream_status in (401, 403):
                code = "provider_auth_rejected"
            elif upstream_status == 402:
                code = "provider_quota_or_billing"
            elif upstream_status == 404:
                code = "model_route_not_found"
            elif upstream_status == 429:
                code = "provider_rate_limited"
            elif upstream_status >= 500:
                code = "provider_upstream_server_error"
            else:
                code = "provider_request_rejected"
            raise ProviderUnavailable(
                "The model provider rejected or could not process the request",
                diagnostic_code=code,
                upstream_status=upstream_status,
            ) from exc
        except (httpx.HTTPError, ValueError) as exc:
            raise ProviderUnavailable("The model provider request failed", diagnostic_code="network_or_response_error") from exc

        try:
            answer = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise ProviderUnavailable("The model provider returned an unsupported response", diagnostic_code="invalid_provider_response") from exc

        if not isinstance(answer, str) or not answer.strip():
            raise ProviderUnavailable("The model provider returned an empty response", diagnostic_code="empty_provider_response")
        return answer.strip()
