import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.core.rate_limit import enforce_chat_rate_limit
from app.providers.openrouter import (
    OpenRouterProvider,
    ProviderNotConfigured,
    ProviderUnavailable,
)
from app.schemas.chat import ChatRequest, ChatResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["chat"])


def get_provider() -> OpenRouterProvider:
    return OpenRouterProvider()


@router.post("/chat", response_model=ChatResponse)
async def create_chat_completion(
    request: ChatRequest,
    http_request: Request,
    provider: OpenRouterProvider = Depends(get_provider),
) -> ChatResponse:
    enforce_chat_rate_limit(http_request)
    try:
        answer = await provider.complete(request.messages)
    except ProviderNotConfigured as exc:
        logger.error("model_provider_not_configured")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "model_not_configured", "message": "SILENT AI model access is not configured yet."},
        ) from exc
    except ProviderUnavailable as exc:
        logger.warning(
            "model_provider_unavailable diagnostic_code=%s upstream_status=%s",
            exc.diagnostic_code,
            exc.upstream_status,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "model_unavailable", "message": "The model provider is temporarily unavailable. Please try again."},
        ) from exc
    return ChatResponse(message=answer)
