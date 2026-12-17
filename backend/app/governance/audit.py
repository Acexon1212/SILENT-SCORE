"""Append-only, hash-chained governance audit log backed by SQLite.

Set SILENT_AUDIT_DB_PATH to a persistent mounted path in production. The
hash chain is tamper-evident, not a substitute for access controls or backups.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4


GENESIS_HASH = "0" * 64


def _database_path() -> str:
    return os.getenv("SILENT_AUDIT_DB_PATH", "./data/silent-governance-audit.sqlite3")


def _connect(path: str | None = None) -> sqlite3.Connection:
    target = path or _database_path()
    Path(target).parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(target, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS governance_audit (
            sequence INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT NOT NULL UNIQUE,
            occurred_at TEXT NOT NULL,
            actor TEXT NOT NULL,
            event_type TEXT NOT NULL,
            subject TEXT NOT NULL,
            details_json TEXT NOT NULL,
            previous_hash TEXT NOT NULL,
            event_hash TEXT NOT NULL UNIQUE
        )
        """
    )
    return connection


def _canonical_event(
    event_id: str,
    occurred_at: str,
    actor: str,
    event_type: str,
    subject: str,
    details_json: str,
    previous_hash: str,
) -> str:
    return json.dumps(
        {
            "event_id": event_id,
            "occurred_at": occurred_at,
            "actor": actor,
            "event_type": event_type,
            "subject": subject,
            "details_json": details_json,
            "previous_hash": previous_hash,
        },
        sort_keys=True,
        separators=(",", ":"),
    )


def append_event(
    *,
    actor: str,
    event_type: str,
    subject: str,
    details: dict[str, Any] | None = None,
    path: str | None = None,
) -> dict[str, Any]:
    """Persist one event and link it cryptographically to the previous event."""
    if not actor.strip() or not event_type.strip() or not subject.strip():
        raise ValueError("actor, event_type and subject are required")
    details_json = json.dumps(details or {}, sort_keys=True, separators=(",", ":"))
    with _connect(path) as connection:
        # Serialize writers so concurrent events cannot fork the hash chain.
        connection.execute("BEGIN IMMEDIATE")
        previous = connection.execute(
            "SELECT event_hash FROM governance_audit ORDER BY sequence DESC LIMIT 1"
        ).fetchone()
        previous_hash = previous["event_hash"] if previous else GENESIS_HASH
        event_id = str(uuid4())
        occurred_at = datetime.now(timezone.utc).isoformat()
        canonical = _canonical_event(
            event_id, occurred_at, actor, event_type, subject, details_json, previous_hash
        )
        event_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        connection.execute(
            """
            INSERT INTO governance_audit
            (event_id, occurred_at, actor, event_type, subject, details_json, previous_hash, event_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (event_id, occurred_at, actor, event_type, subject, details_json, previous_hash, event_hash),
        )
    return {
        "event_id": event_id,
        "occurred_at": occurred_at,
        "actor": actor,
        "event_type": event_type,
        "subject": subject,
        "details": details or {},
        "previous_hash": previous_hash,
        "event_hash": event_hash,
    }


def read_events(*, limit: int = 100, path: str | None = None) -> list[dict[str, Any]]:
    """Read newest audit events, newest first."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")
    with _connect(path) as connection:
        rows = connection.execute(
            "SELECT * FROM governance_audit ORDER BY sequence DESC LIMIT ?", (limit,)
        ).fetchall()
    events = []
    for row in rows:
        events.append(
            {
                "event_id": row["event_id"],
                "occurred_at": row["occurred_at"],
                "actor": row["actor"],
                "event_type": row["event_type"],
                "subject": row["subject"],
                "details": json.loads(row["details_json"]),
                "previous_hash": row["previous_hash"],
                "event_hash": row["event_hash"],
            }
        )
    return events


def verify_chain(*, path: str | None = None) -> bool:
    """Verify ordering and hashes across the complete persisted audit history."""
    with _connect(path) as connection:
        rows = connection.execute(
            "SELECT * FROM governance_audit ORDER BY sequence ASC"
        ).fetchall()
    previous_hash = GENESIS_HASH
    for row in rows:
        if row["previous_hash"] != previous_hash:
            return False
        canonical = _canonical_event(
            row["event_id"],
            row["occurred_at"],
            row["actor"],
            row["event_type"],
            row["subject"],
            row["details_json"],
            row["previous_hash"],
        )
        expected = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        if not hmac.compare_digest(expected, row["event_hash"]):
            return False
        previous_hash = row["event_hash"]
    return True
