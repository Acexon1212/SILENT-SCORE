"""Fail-closed authorization policy for SILENT AI actions.

This module is a policy decision layer only. It does not authenticate users,
persist approvals, or execute operations. Production integrations must obtain
approval records from a trusted owner-authenticated service.
"""
from dataclasses import dataclass
from enum import StrEnum


class Action(StrEnum):
    RESEARCH = "research"
    ANALYSE = "analyse"
    SELF_CRITIQUE = "self_critique"
    PREPARE_PATCH = "prepare_patch"
    RUN_ISOLATED_TESTS = "run_isolated_tests"
    MODIFY_PRODUCTION = "modify_production"
    CHANGE_SAFETY_POLICY = "change_safety_policy"
    DEPLOY_PRODUCTION = "deploy_production"


@dataclass(frozen=True)
class ApprovalGrant:
    """An owner-issued approval scoped to one exact action and artifact."""

    action: Action
    artifact_digest: str
    approver_id: str
    approval_id: str


@dataclass(frozen=True)
class PolicyDecision:
    allowed: bool
    reason: str


_APPROVAL_REQUIRED = {
    Action.MODIFY_PRODUCTION,
    Action.CHANGE_SAFETY_POLICY,
    Action.DEPLOY_PRODUCTION,
}

_AUTONOMOUS_ALLOWED = {
    Action.RESEARCH,
    Action.ANALYSE,
    Action.SELF_CRITIQUE,
    Action.PREPARE_PATCH,
    Action.RUN_ISOLATED_TESTS,
}


def authorize_action(
    action: Action,
    *,
    artifact_digest: str | None = None,
    approval: ApprovalGrant | None = None,
) -> PolicyDecision:
    """Decide whether an operation is permitted; unknown cases fail closed.

    Approval must be owner-issued by a trusted layer and match both the exact
    action and artifact digest. This function deliberately does not decide
    whether an approver is truly the owner; authentication and persistence
    belong to the future approval service.
    """
    if action in _AUTONOMOUS_ALLOWED:
        return PolicyDecision(True, "Action is permitted within configured boundaries.")

    if action not in _APPROVAL_REQUIRED:
        return PolicyDecision(False, "Unknown action; denied by default.")

    if not artifact_digest or not artifact_digest.strip():
        return PolicyDecision(False, "A specific artifact digest is required for approval.")

    if approval is None:
        return PolicyDecision(False, "Explicit owner approval is required.")

    if not approval.approver_id.strip() or not approval.approval_id.strip():
        return PolicyDecision(False, "Approval record is incomplete.")

    if approval.action != action:
        return PolicyDecision(False, "Approval does not cover this action.")

    if approval.artifact_digest != artifact_digest:
        return PolicyDecision(False, "Approval does not match this exact artifact.")

    return PolicyDecision(True, "Matching approval supplied; trusted approval verification is still required.")
