"""Bounded in-memory sliding-window limits for the single free Render instance."""
from __future__ import annotations
from collections import defaultdict, deque
from threading import Lock
from time import monotonic
from fastapi import HTTPException, Request, status
_WINDOW_SECONDS = 60.0
_USER_MAX_REQUESTS = 10
_IP_MAX_REQUESTS = 30
_requests: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()

def _check(identity: str, maximum: int, now: float) -> None:
    events = _requests[identity]
    while events and now - events[0] >= _WINDOW_SECONDS:
        events.popleft()
    if len(events) >= maximum:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail={"code": "rate_limited", "message": "Too many requests. Please wait a minute and try again."}, headers={"Retry-After": "60"})
    events.append(now)

def enforce_chat_rate_limit(request: Request, user_id: str) -> None:
    """Limit authenticated user and direct client IP; do not trust forwarded headers."""
    client = request.client
    ip = client.host if client else "unknown"
    now = monotonic()
    with _lock:
        _check(f"user:{user_id}", _USER_MAX_REQUESTS, now)
        _check(f"ip:{ip}", _IP_MAX_REQUESTS, now)
        expired = [key for key, events in _requests.items() if not events or now - events[-1] >= _WINDOW_SECONDS]
        for key in expired:
            _requests.pop(key, None)
