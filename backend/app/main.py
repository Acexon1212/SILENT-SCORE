import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import allowed_origins
from app.api.routes.chat import router as chat_router
from app.api.routes.governance import router as governance_router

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
    allow_headers=["Content-Type"],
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


app.include_router(chat_router)
app.include_router(governance_router)
