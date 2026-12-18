from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app.core.rate_limit import enforce_chat_rate_limit

app = FastAPI()


@app.get("/test-limit")
async def limited_endpoint(request: Request):
    enforce_chat_rate_limit(request, "owner-user-1")
    return {"ok": True}


def test_rate_limit_allows_ten_and_blocks_eleventh() -> None:
    from app.core import rate_limit

    rate_limit._requests.clear()
    client = TestClient(app)
    for _ in range(10):
        assert client.get("/test-limit").status_code == 200
    blocked = client.get("/test-limit")
    assert blocked.status_code == 429
    assert blocked.headers["retry-after"] == "60"


def test_rate_limit_is_scoped_to_authenticated_user() -> None:
    from app.core import rate_limit

    rate_limit._requests.clear()
    client = TestClient(app)
    for _ in range(10):
        assert client.get("/test-limit").status_code == 200
    assert "user:owner-user-1" in rate_limit._requests
