from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.rate_limit import enforce_chat_rate_limit

app = FastAPI()


@app.get("/limited")
async def limited():
    from fastapi import Request, Depends
    return {"ok": True}


def test_rate_limit_allows_ten_and_blocks_eleventh(monkeypatch) -> None:
    from app.core import rate_limit

    rate_limit._requests.clear()
    client = TestClient(app)

    @app.get("/test-limit")
    async def test_limit(request: __import__("fastapi").Request):
        enforce_chat_rate_limit(request)
        return {"ok": True}

    for _ in range(10):
        assert client.get("/test-limit").status_code == 200
    blocked = client.get("/test-limit")
    assert blocked.status_code == 429
    assert blocked.headers["retry-after"] == "60"
