import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import allowed_origins
from app.api.routes.chat import router as chat_router
from app.api.routes.governance import router as governance_router
from app.api.routes.repository import router as repository_router
from app.governance.audit import verify_chain

app = FastAPI(
    title="SILENT AI API",
    version="0.1.0",
    docs_url=None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.get("/health", tags=["system"])
async def health() -> dict[str, str | bool]:
    """Liveness only; intentionally reveals no provider or secret configuration."""
    return {
        "status": "ok",
        "service": "silent-ai-api",
        "api_version": "v1",
        "model_configured": bool(os.getenv("SILENT_MODEL_API_KEY", "").strip()),
    }


@app.get("/ready", tags=["system"])
async def readiness() -> dict[str, str | bool]:
    """Readiness check that verifies the configured governance audit store."""
    try:
        chain_valid = verify_chain()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Governance audit storage is unavailable.",
        ) from exc
    if not chain_valid:
        raise HTTPException(
            status_code=503,
            detail="Governance audit integrity check failed.",
        )
    return {
        "status": "ready",
        "audit_storage": "available",
        "audit_chain_valid": True,
    }


app.include_router(chat_router)
app.include_router(governance_router)
app.include_router(repository_router)
