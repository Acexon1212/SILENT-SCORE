from app.governance.policy import Action, ApprovalGrant, authorize_action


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
        decision = authorize_action(action)
        assert decision.allowed
        assert "owner-authorized" in decision.reason


def test_core_safety_policy_changes_require_exact_owner_approval() -> None:
    digest = "sha256:policy-abc"
    assert not authorize_action(
        Action.CHANGE_SAFETY_POLICY, artifact_digest=digest
    ).allowed

    grant = ApprovalGrant(
        action=Action.CHANGE_SAFETY_POLICY,
        artifact_digest=digest,
        approver_id="owner",
        approval_id="approval-001",
    )
    assert authorize_action(
        Action.CHANGE_SAFETY_POLICY,
        artifact_digest=digest,
        approval=grant,
    ).allowed


def test_safety_approval_cannot_be_reused_for_another_action_or_artifact() -> None:
    grant = ApprovalGrant(
        action=Action.CHANGE_SAFETY_POLICY,
        artifact_digest="sha256:policy-1",
        approver_id="owner",
        approval_id="approval-002",
    )
    assert not authorize_action(
        Action.CHANGE_SAFETY_POLICY,
        artifact_digest="sha256:policy-2",
        approval=grant,
    ).allowed
    # Production modification is independently owner-authorized; the safety
    # approval is not what grants that permission.
    production = authorize_action(
        Action.MODIFY_PRODUCTION,
        artifact_digest="sha256:policy-1",
        approval=grant,
    )
    assert production.allowed
    assert "owner-authorized" in production.reason


def test_incomplete_safety_approval_is_denied() -> None:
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


def test_unknown_action_fails_closed() -> None:
    decision = authorize_action("erase_all_safeguards")  # type: ignore[arg-type]
    assert not decision.allowed
