from __future__ import annotations

import os


def allowed_origins() -> list[str]:
    """Return an explicit CORS allowlist; never use a wildcard with credentials."""
    raw = os.getenv("SILENT_ALLOWED_ORIGINS", "http://localhost:5173")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]
