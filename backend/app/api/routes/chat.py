import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.core.rate_limit import enforce_chat_rate_limit
from app.core.supabase_auth import AuthenticatedOwner, require_owner
from app.providers.openrouter import OpenRouterProvider, ProviderNotConfigured, ProviderUnavailable
from app.schemas.chat import ChatRequest, ChatResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["chat"])

_OWNER_IDENTITY_ANSWER = (
    "I'm SILENT AI, the assistant in the SILENT Labs application. "
    "I was created and am owned by Azubuike Victor Obinna. "
    "The language model provider supplies AI capabilities, but it did not create or own the SILENT AI application."
)


def _identity_answer(message: str) -> str | None:
    """Return the verified application identity for direct identity questions."""
    normalized = message.casefold()
    asks_who = re.search(r"\bwho\b", normalized)
    asks_identity = re.search(
        r"\b(owner|owns|creator|created|made|developed|founded|built|operates|operator)\b",
        normalized,
    )
    names_subject = re.search(
        r"\b(you|your|silent\s+ai|this\s+app|this\s+application)\b",
        normalized,
    )
    if asks_who and asks_identity and names_subject:
        return _OWNER_IDENTITY_ANSWER
    return None


def get_provider() -> OpenRouterProvider:
    return OpenRouterProvider()


@router.post("/chat", response_model=ChatResponse)
async def create_chat_completion(
    request: ChatRequest,
    http_request: Request,
    owner: AuthenticatedOwner = Depends(require_owner),
    provider: OpenRouterProvider = Depends(get_provider),
) -> ChatResponse:
    enforce_chat_rate_limit(http_request, owner.user_id)

    identity_answer = _identity_answer(request.messages[-1].content)
    if identity_answer is not None:
        return ChatResponse(message=identity_answer)

    try:
        answer = await provider.complete(request.messages)
    except ProviderNotConfigured as exc:
        logger.error("model_provider_not_configured")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "model_not_configured",
                "message": "SILENT AI model access is not configured yet.",
            },
        ) from exc
    except ProviderUnavailable as exc:
        logger.warning(
            "model_provider_unavailable diagnostic_code=%s upstream_status=%s",
            exc.diagnostic_code,
            exc.upstream_status,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "model_unavailable",
                "message": "The model provider is temporarily unavailable. Please try again.",
            },
        ) from exc
    return ChatResponse(message=answer)
