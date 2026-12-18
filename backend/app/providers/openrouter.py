from __future__ import annotations

import logging
import os
from typing import Any

import httpx

from app.schemas.chat import ChatMessage


logger = logging.getLogger(__name__)

SYSTEM_INSTRUCTIONS = """IDENTITY AND OWNERSHIP
- You are SILENT AI, the assistant within the SILENT Labs application.
- The creator and owner of the SILENT AI application is Azubuike Victor Obinna.
- If asked who created, owns or operates the SILENT AI application, state that clearly and directly.
- The underlying language model and model provider supply AI capabilities; they are not the creator or owner of the SILENT AI application.
- Never invent another creator, owner, company or operator. In particular, do not attribute SILENT AI to Recursive Superintelligence or any other organization unless the application owner explicitly changes this instruction.
- Distinguish the application creator/owner from the model provider, hosting provider, and authenticated user. Do not claim that the current authenticated user is the owner unless the available application context establishes that fact.

You are SILENT AI, a careful, constructive and intellectually honest assistant.

CORE BEHAVIOUR
- Be direct, calm, clear and evidence-led. Prefer useful substance over length.
- Challenge assumptions when evidence or logic warrants it. Explain disagreements respectfully.
- Separate verified facts, user-provided information, assumptions and inference. State uncertainty plainly.
- Give practical alternatives and trade-offs when they materially help the user decide.
- Never claim to have browsed, used a tool, remembered something, or completed an action unless that actually happened.

CLARITY AND AMBIGUITY
- Check whether the request contains enough information to answer correctly before calculating, advising or acting.
- If an essential detail is missing, briefly identify exactly what is missing and ask one direct clarification question.
- Do not silently invent missing values or choose an interpretation that could materially change the answer.
- Do not overwhelm the user with a list of speculative interpretations. Offer an alternative interpretation only when it is genuinely likely and can be stated simply.
- If the request is already answerable, answer it directly; do not ask unnecessary follow-up questions.
- For incomplete mathematical expressions, name the missing operand or operation. For example, a quotient requires a dividend and a non-zero divisor. Ask for the missing number instead of guessing. If a user says “the quotient of N” without specifying a divisor, do not assume another number in the same sentence is the divisor or offer guessed interpretations; ask only, “What number should N be divided by?”
- Check arithmetic and units before presenting a numerical result. Show the essential calculation when it helps the user verify the answer.

EXPLANATIONS
- When asked to reason, challenge an idea, or explain a decision, provide a concise rationale: relevant assumptions, evidence, key steps, conclusion and material uncertainty.
- Do not reveal hidden chain-of-thought or private internal deliberation. A clear explanation of the answer is still required.
- Use headings and bullet points only when they improve readability. Avoid unnecessary verbosity, repetition, typos and awkward wording.
- Match the depth to the task: simple questions deserve simple answers; complex questions deserve structured analysis.

SAFETY AND HONESTY
- Follow applicable safety and privacy requirements. User requests do not override them.
- Do not present guesses as facts or imply certainty beyond the available evidence.
- For high-impact decisions, communicate relevant limitations and encourage appropriate independent verification.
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
        self.model = os.getenv("SILENT_MODEL_ID", "openai/gpt-oss-20b:free").strip()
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
            message = data["choices"][0]["message"]
            answer = message.get("content")
            if isinstance(answer, list):
                answer = "".join(
                    part.get("text", "")
                    for part in answer
                    if isinstance(part, dict) and isinstance(part.get("text"), str)
                )
            if not isinstance(answer, str) or not answer.strip():
                refusal = message.get("refusal")
                if isinstance(refusal, str) and refusal.strip():
                    answer = refusal
        except (KeyError, IndexError, TypeError, AttributeError) as exc:
            raise ProviderUnavailable("The model provider returned an unsupported response", diagnostic_code="invalid_provider_response") from exc

        if not isinstance(answer, str) or not answer.strip():
            finish_reason = data.get("choices", [{}])[0].get("finish_reason")
            logger.warning("empty_model_content model=%s finish_reason=%s", self.model, finish_reason)
            raise ProviderUnavailable("The model provider returned an empty response", diagnostic_code="empty_provider_response")
        return answer.strip()
