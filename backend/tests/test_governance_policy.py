from app.governance.policy import (
    Action,
    ApprovalGrant,
    authorize_action,
)


def test_research_and_isolated_work_are_allowed_without_approval() -> None:
    for action in (
        Action.RESEARCH,
        Action.ANALYSE,
        Action.SELF_CRITIQUE,
        Action.PREPARE_PATCH,
        Action.RUN_ISOLATED_TESTS,
    ):
        assert authorize_action(action).allowed


def test_production_changes_and_deployments_are_autonomous() -> None:
    for action in (Action.MODIFY_PRODUCTION, Action.DEPLOY_PRODUCTION):
        assert authorize_action(action).allowed


def test_core_safety_policy_changes_require_exact_owner_approval() -> None:
    decision = authorize_action(Action.CHANGE_SAFETY_POLICY, artifact_digest="sha256:abc")
    assert not decision.allowed
    assert "approval" in decision.reason.lower()


def test_production_action_requires_exact_action_and_artifact_approval() -> None:
    grant = ApprovalGrant(
        action=Action.DEPLOY_PRODUCTION,
        artifact_digest="sha256:release-123",
        approver_id="owner",
        approval_id="approval-001",
    )

    assert authorize_action(
        Action.DEPLOY_PRODUCTION,
        artifact_digest="sha256:release-123",
        approval=grant,
    ).allowed

    assert not authorize_action(
        Action.DEPLOY_PRODUCTION,
        artifact_digest="sha256:release-124",
        approval=grant,
    ).allowed

    assert not authorize_action(
        Action.MODIFY_PRODUCTION,
        artifact_digest="sha256:release-123",
        approval=grant,
    ).allowed


def test_approval_cannot_be_used_without_artifact_digest() -> None:
    grant = ApprovalGrant(
        action=Action.MODIFY_PRODUCTION,
        artifact_digest="sha256:patch-1",
        approver_id="owner",
        approval_id="approval-002",
    )
    assert not authorize_action(Action.MODIFY_PRODUCTION, approval=grant).allowed


def test_incomplete_approval_is_denied() -> None:
    grant = ApprovalGrant(
        action=Action.CHANGE_SAFETY_POLICY,
        artifact_digest="sha256:policy-1",
        approver_id="",
        approval_id="approval-003",
    )
    assert not authorize_action(
        Action.CHANGE_SAFETY_POLICY,
        artifact_digest="sha256:policy-1",
        approval=grant,
    ).allowed
