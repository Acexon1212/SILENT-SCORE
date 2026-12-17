"""Owner-protected, audited draft pull-request endpoint."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.governance.owner_auth import OwnerPrincipal, require_owner
from app.governance.policy import Action
from app.governance.repository_executor import (
    RepositoryExecutorError,
    RepositoryExecutorNotConfigured,
    RepositoryPatchRejected,
    create_draft_pull_request,
    patch_digest,
)
from app.governance.runtime import GovernanceAuditUnavailable, authorize_and_run
from app.schemas.repository import CreateRepositoryPullRequestRequest


router = APIRouter(prefix="/api/v1/admin/repository", tags=["repository"])


@router.post("/pull-requests")
def create_repository_pull_request(
    request: CreateRepositoryPullRequestRequest,
    owner: OwnerPrincipal = Depends(require_owner),
) -> dict[str, object]:
    """Create a draft PR after owner authentication and a durable audit record."""
    files = [item.model_dump() for item in request.files]
    try:
        digest = patch_digest(title=request.title, summary=request.summary, files=files)
        result = authorize_and_run(
            action=Action.PREPARE_PATCH,
            actor=owner.subject,
            subject=f"github-draft-pr:{digest[:16]}",
            artifact_digest=f"sha256:{digest}",
            operation=lambda: create_draft_pull_request(
                title=request.title,
                summary=request.summary,
                files=files,
            ),
        )
    except RepositoryPatchRejected as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RepositoryExecutorNotConfigured as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "repository_executor_not_configured",
                "message": "The GitHub App repository executor is not configured.",
            },
        ) from exc
    except RepositoryExecutorError as exc:
        raise HTTPException(
            status_code=502,
            detail={"code": "repository_provider_unavailable", "message": str(exc)},
        ) from exc
    except GovernanceAuditUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "governance_audit_unavailable",
                "message": "The operation was blocked because governance audit storage is unavailable.",
            },
        ) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    return {"status": "draft_pull_request_created", **result}
