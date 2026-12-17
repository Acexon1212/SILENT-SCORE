"""Authorization policy for SILENT AI autonomous operations.

Production code changes and deployments are owner-authorized for autonomous
operation. Core safety-policy changes remain owner-approved proposals. This
module does not itself authenticate users, persist audit events, or execute
operations; callers must enforce those controls separately.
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
}

_AUTONOMOUS_ALLOWED = {
    Action.RESEARCH,
    Action.ANALYSE,
    Action.SELF_CRITIQUE,
    Action.PREPARE_PATCH,
    Action.RUN_ISOLATED_TESTS,
    Action.MODIFY_PRODUCTION,
    Action.DEPLOY_PRODUCTION,
}


def authorize_action(
    action: Action,
    *,
    artifact_digest: str | None = None,
    approval: ApprovalGrant | None = None,
) -> PolicyDecision:
    """Decide whether an operation is permitted; unknown cases fail closed.

    Production modification and deployment are autonomously permitted under
    the owner-authorized policy. Core safety-policy changes require an exact
    artifact approval verified by a trusted owner-authenticated layer.
    """
    if action in _AUTONOMOUS_ALLOWED:
        return PolicyDecision(True, "Action is permitted under the owner-authorized autonomy policy.")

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
