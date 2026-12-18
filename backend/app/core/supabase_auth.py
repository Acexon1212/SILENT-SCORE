"""Supabase Auth token verification and owner-only access control."""
from __future__ import annotations

import os
from dataclasses import dataclass

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedOwner:
    user_id: str
    email: str


async def require_owner(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthenticatedOwner:
    """Verify the bearer token with Supabase Auth and enforce the owner allowlist."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "authentication_required", "message": "Sign in to use SILENT AI."},
            headers={"WWW-Authenticate": "Bearer"},
        )

    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    anon_key = os.getenv("SUPABASE_ANON_KEY", "").strip()
    allowed = {
        value.strip().casefold()
        for value in os.getenv("SILENT_OWNER_EMAILS", "").split(",")
        if value.strip()
    }
    if not supabase_url or not anon_key or not allowed:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "auth_not_configured", "message": "Private sign-in is not configured."},
        )

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(
                f"{supabase_url}/auth/v1/user",
                headers={
                    "apikey": anon_key,
                    "Authorization": f"Bearer {credentials.credentials}",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "auth_provider_unavailable", "message": "Sign-in verification is temporarily unavailable."},
        ) from exc

    if response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_session", "message": "Your session is invalid or expired. Please sign in again."},
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user = response.json()
        email = str(user.get("email") or "").strip()
        user_id = str(user.get("id") or "").strip()
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=401, detail={"code": "invalid_session", "message": "Invalid sign-in session."}) from exc

    if not user_id or not email or email.casefold() not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "owner_only", "message": "This SILENT AI preview is restricted to its owner."},
        )
    return AuthenticatedOwner(user_id=user_id, email=email)
