"""Runtime enforcement wrapper for governed SILENT AI operations.

Every internal operation that can modify production state or policy must be
invoked through this wrapper. It records the decision before execution and
fails closed when the audit store cannot record that decision.
"""
from __future__ import annotations

from collections.abc import Callable
from typing import TypeVar

from app.governance.audit import append_event
from app.governance.policy import Action, ApprovalGrant, PolicyDecision, authorize_action

T = TypeVar("T")


class GovernanceAuditUnavailable(RuntimeError):
    """Raised when an action cannot be safely audited before execution."""


def authorize_and_run(
    *,
    action: Action,
    actor: str,
    subject: str,
    operation: Callable[[], T],
    artifact_digest: str | None = None,
    approval: ApprovalGrant | None = None,
    approval_verifier: Callable[[ApprovalGrant, str], bool] | None = None,
    audit_path: str | None = None,
) -> T:
    """Audit, authorize and execute one operation.

    Safety-policy approval is accepted only when a trusted verifier confirms
    the exact approval against the exact artifact digest. Production changes
    and deployments follow the owner-authorized autonomous policy.
    """
    if not actor.strip() or not subject.strip():
        raise ValueError("actor and subject are required")

    verified_approval = None
    if (
        action == Action.CHANGE_SAFETY_POLICY
        and approval is not None
        and artifact_digest
        and approval_verifier is not None
        and approval_verifier(approval, artifact_digest)
    ):
        verified_approval = approval

    decision: PolicyDecision = authorize_action(
        action,
        artifact_digest=artifact_digest,
        approval=verified_approval,
    )
    event_type = "governance.action.authorized" if decision.allowed else "governance.action.denied"

    try:
        append_event(
            actor=actor,
            event_type=event_type,
            subject=subject,
            details={
                "action": action.value,
                "artifact_digest": artifact_digest,
                "allowed": decision.allowed,
                "reason": decision.reason,
            },
            path=audit_path,
        )
    except Exception as exc:
        raise GovernanceAuditUnavailable(
            "Governance audit is unavailable; operation was not executed."
        ) from exc

    if not decision.allowed:
        raise PermissionError(decision.reason)

    try:
        result = operation()
    except Exception as exc:
        try:
            append_event(
                actor=actor,
                event_type="governance.action.failed",
                subject=subject,
                details={"action": action.value, "error_type": type(exc).__name__},
                path=audit_path,
            )
        except Exception:
            pass
        raise

    append_event(
        actor=actor,
        event_type="governance.action.completed",
        subject=subject,
        details={"action": action.value, "artifact_digest": artifact_digest},
        path=audit_path,
    )
    return result
