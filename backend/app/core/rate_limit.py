from __future__ import annotations

from collections import defaultdict, deque
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request, status

_WINDOW_SECONDS = 60.0
_MAX_REQUESTS = 10
_requests: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()


def enforce_chat_rate_limit(request: Request) -> None:
    """Basic single-instance throttle; replace with shared storage before scaling."""
    client = request.client
    identity = client.host if client else "unknown"
    now = monotonic()
    with _lock:
        events = _requests[identity]
        while events and now - events[0] >= _WINDOW_SECONDS:
            events.popleft()
        if len(events) >= _MAX_REQUESTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={"code": "rate_limited", "message": "Too many requests. Please wait a minute and try again."},
                headers={"Retry-After": "60"},
            )
        events.append(now)
