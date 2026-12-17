"""Owner-protected read access to the governance audit trail."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.governance.audit import read_events
from app.governance.owner_auth import OwnerPrincipal, require_owner

router = APIRouter(prefix="/api/v1/admin/governance", tags=["governance"])


@router.get("/audit")
def governance_audit(
    limit: int = Query(default=100, ge=1, le=500),
    _owner: OwnerPrincipal = Depends(require_owner),
) -> dict[str, object]:
    """Return recent audit events; never expose this endpoint publicly."""
    return {"events": read_events(limit=limit)}
