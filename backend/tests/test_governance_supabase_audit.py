from __future__ import annotations

from typing import Any

import pytest

from app.governance import audit


class FakeResponse:
    def __init__(self, payload: Any) -> None:
        self.payload = payload

    def raise_for_status(self) -> None:
        return None

    def json(self) -> Any:
        return self.payload


def test_supabase_append_uses_backend_only_secret_header(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_AUDIT_BACKEND", "supabase")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "public-anon-key")
    monkeypatch.setenv("SILENT_AUDIT_API_SECRET", "x" * 64)
    captured = {}

    def fake_post(url, *, headers, json, timeout):
        captured.update(url=url, headers=headers, json=json, timeout=timeout)
        return FakeResponse({"event_hash": "a" * 64, "event_type": "test"})

    monkeypatch.setattr(audit.httpx, "post", fake_post)
    result = audit.append_event(
        actor="silent-ai",
        event_type="test",
        subject="unit-test",
        details={"passed": True},
    )

    assert result["event_hash"] == "a" * 64
    assert captured["url"].endswith("/rest/v1/rpc/silent_append_governance_event")
    assert captured["headers"]["apikey"] == "public-anon-key"
    assert captured["headers"]["x-silent-audit-secret"] == "x" * 64
    assert captured["json"]["p_details"] == {"passed": True}
    assert captured["timeout"] == 10.0


def test_supabase_audit_fails_closed_when_secret_is_missing(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_AUDIT_BACKEND", "supabase")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "public-anon-key")
    monkeypatch.delenv("SILENT_AUDIT_API_SECRET", raising=False)

    with pytest.raises(RuntimeError, match="not fully configured"):
        audit.append_event(
            actor="silent-ai",
            event_type="test",
            subject="must-not-fallback",
        )


def test_supabase_read_and_verify_use_remote_rpc(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_AUDIT_BACKEND", "supabase")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "public-anon-key")
    monkeypatch.setenv("SILENT_AUDIT_API_SECRET", "x" * 64)
    calls = []

    def fake_post(url, **kwargs):
        calls.append(url)
        if url.endswith("silent_read_governance_events"):
            return FakeResponse([{"event_type": "test"}])
        return FakeResponse(True)

    monkeypatch.setattr(audit.httpx, "post", fake_post)
    assert audit.read_events(limit=7) == [{"event_type": "test"}]
    assert audit.verify_chain() is True
    assert calls == [
        "https://example.supabase.co/rest/v1/rpc/silent_read_governance_events",
        "https://example.supabase.co/rest/v1/rpc/silent_verify_governance_chain",
    ]


def test_unknown_audit_backend_fails_closed(monkeypatch) -> None:
    monkeypatch.setenv("SILENT_AUDIT_BACKEND", "remote-magic")
    with pytest.raises(RuntimeError, match="Unsupported"):
        audit.read_events()
