import sqlite3

from app.governance.audit import append_event, read_events, verify_chain


def test_audit_events_persist_and_form_valid_hash_chain(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")
    first = append_event(
        actor="owner",
        event_type="policy.updated",
        subject="governance-policy",
        details={"version": "v2"},
        path=database,
    )
    second = append_event(
        actor="silent-ai",
        event_type="release.completed",
        subject="commit:abc123",
        details={"tests_passed": True},
        path=database,
    )

    assert first["previous_hash"] == "0" * 64
    assert second["previous_hash"] == first["event_hash"]
    assert verify_chain(path=database)
    events = read_events(limit=10, path=database)
    assert [event["event_type"] for event in events] == [
        "release.completed",
        "policy.updated",
    ]


def test_audit_chain_detects_tampered_event(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")
    append_event(
        actor="owner",
        event_type="policy.updated",
        subject="governance-policy",
        path=database,
    )
    with sqlite3.connect(database) as connection:
        connection.execute(
            "UPDATE governance_audit SET subject = ? WHERE sequence = 1",
            ("tampered",),
        )
    assert not verify_chain(path=database)


def test_audit_rejects_empty_identity_fields(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")
    try:
        append_event(actor="", event_type="x", subject="y", path=database)
    except ValueError:
        pass
    else:
        raise AssertionError("empty actor should be rejected")


def test_concurrent_writers_preserve_a_single_valid_chain(tmp_path) -> None:
    from concurrent.futures import ThreadPoolExecutor

    database = str(tmp_path / "concurrent-audit.sqlite3")

    def write_event(index: int) -> None:
        append_event(
            actor="silent-ai",
            event_type="test.concurrent",
            subject=f"event:{index}",
            path=database,
        )

    with ThreadPoolExecutor(max_workers=8) as executor:
        list(executor.map(write_event, range(24)))

    assert verify_chain(path=database)
    assert len(read_events(limit=100, path=database)) == 24
