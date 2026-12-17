"""Owner authentication primitives for protected governance operations.

The owner token must be configured in the backend secret manager. This module
never accepts credentials from prompts, query parameters, or request bodies.
"""
from __future__ import annotations

import hmac
import os
from dataclasses import dataclass

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class OwnerPrincipal:
    subject: str = "owner"


def verify_owner_token(token: str | None) -> OwnerPrincipal:
    """Validate the configured owner bearer token using constant-time comparison."""
    expected = os.getenv("SILENT_OWNER_TOKEN", "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Owner authentication is not configured.",
        )
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Owner authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return OwnerPrincipal()


def require_owner(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> OwnerPrincipal:
    """FastAPI dependency for routes restricted to the authenticated owner."""
    token = credentials.credentials if credentials and credentials.scheme.lower() == "bearer" else None
    return verify_owner_token(token)
