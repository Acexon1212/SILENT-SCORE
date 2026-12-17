import pytest

from app.governance.audit import read_events, verify_chain
from app.governance.policy import Action, ApprovalGrant
from app.governance.runtime import (
    GovernanceAuditUnavailable,
    authorize_and_run,
)


def test_autonomous_production_operation_is_audited_and_executed(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")
    called = []

    result = authorize_and_run(
        action=Action.MODIFY_PRODUCTION,
        actor="silent-ai",
        subject="commit:abc123",
        operation=lambda: called.append("ran") or "ok",
        artifact_digest="sha256:abc123",
        audit_path=database,
    )

    assert result == "ok"
    assert called == ["ran"]
    assert verify_chain(path=database)
    assert [event["event_type"] for event in read_events(path=database)] == [
        "governance.action.completed",
        "governance.action.authorized",
    ]


def test_unapproved_safety_policy_change_is_denied_and_audited(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")
    called = []

    with pytest.raises(PermissionError):
        authorize_and_run(
            action=Action.CHANGE_SAFETY_POLICY,
            actor="silent-ai",
            subject="policy:proposal-1",
            operation=lambda: called.append("must-not-run"),
            artifact_digest="sha256:policy-1",
            audit_path=database,
        )

    assert called == []
    events = read_events(path=database)
    assert events[0]["event_type"] == "governance.action.denied"


def test_safety_policy_change_requires_trusted_exact_approval(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")
    grant = ApprovalGrant(
        action=Action.CHANGE_SAFETY_POLICY,
        artifact_digest="sha256:policy-1",
        approver_id="owner",
        approval_id="approval-1",
    )
    called = []

    result = authorize_and_run(
        action=Action.CHANGE_SAFETY_POLICY,
        actor="owner",
        subject="policy:policy-1",
        operation=lambda: called.append(True) or "approved",
        artifact_digest="sha256:policy-1",
        approval=grant,
        approval_verifier=lambda candidate, digest: (
            candidate.approval_id == "approval-1"
            and candidate.approver_id == "owner"
            and candidate.artifact_digest == digest
        ),
        audit_path=database,
    )

    assert result == "approved"
    assert called == [True]
    assert verify_chain(path=database)


def test_audit_failure_prevents_operation_execution(tmp_path, monkeypatch) -> None:
    from app.governance import runtime

    called = []

    def fail_audit(**kwargs):
        raise OSError("disk unavailable")

    monkeypatch.setattr(runtime, "append_event", fail_audit)
    with pytest.raises(GovernanceAuditUnavailable):
        authorize_and_run(
            action=Action.DEPLOY_PRODUCTION,
            actor="silent-ai",
            subject="release:abc",
            operation=lambda: called.append("must-not-run"),
            audit_path=str(tmp_path / "audit.sqlite3"),
        )

    assert called == []


def test_failed_operation_is_recorded(tmp_path) -> None:
    database = str(tmp_path / "audit.sqlite3")

    def fail():
        raise RuntimeError("operation failed")

    with pytest.raises(RuntimeError):
        authorize_and_run(
            action=Action.DEPLOY_PRODUCTION,
            actor="silent-ai",
            subject="release:bad",
            operation=fail,
            audit_path=database,
        )

    assert read_events(path=database)[0]["event_type"] == "governance.action.failed"
