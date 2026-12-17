"""Repository execution primitives."""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import time
from collections.abc import Mapping, Sequence
from typing import Any

import httpx
import jwt

GITHUB_API = "https://api.github.com"
REPOSITORY = "Acexon1212/SILENT-SCORE"
BASE_BRANCH = "main"
MAX_FILES = 20
MAX_FILE_BYTES = 65_536
MAX_PATCH_BYTES = 150_000
_ALLOWED_PREFIXES = ("backend/app/research/", "backend/app/analysis/", "backend/tests/", "docs/")
_ALLOWED_EXACT = {"README.md"}
_PROTECTED_PATHS = {
    "backend/app/governance/policy.py",
    "backend/app/governance/owner_auth.py",
    "backend/app/governance/audit.py",
    "backend/app/governance/runtime.py",
    "backend/app/governance/repository_executor.py",
    "backend/app/main.py",
    "backend/app/api/routes/repository.py",
    "backend/app/api/routes/chat.py",
    "backend/app/schemas/repository.py",
    "backend/pyproject.toml",
}
_BRANCH_RE = re.compile(r"^silent-ai/patch-[a-f0-9]{12}-[a-f0-9]{6}$")


class RepositoryExecutorNotConfigured(RuntimeError):
    pass


class RepositoryExecutorError(RuntimeError):
    pass


class RepositoryPatchRejected(ValueError):
    pass


def _settings() -> tuple[str, str, str]:
    app_id = os.getenv("SILENT_GITHUB_APP_ID", "").strip()
    installation_id = os.getenv("SILENT_GITHUB_INSTALLATION_ID", "").strip()
    private_key = os.getenv("SILENT_GITHUB_APP_PRIVATE_KEY", "").strip()
    private_key = private_key.replace("\\n", "\n")
    if not app_id or not installation_id or not private_key:
        raise RepositoryExecutorNotConfigured("GitHub App repository execution is not configured.")
    if not app_id.isdigit() or not installation_id.isdigit():
        raise RepositoryExecutorNotConfigured("GitHub App identifiers must be numeric.")
    if "BEGIN" not in private_key or "PRIVATE KEY" not in private_key:
        raise RepositoryExecutorNotConfigured("GitHub App private key is not a valid PEM value.")
    return app_id, installation_id, private_key


def _installation_token() -> str:
    app_id, installation_id, private_key = _settings()
    now = int(time.time())
    try:
        app_jwt = jwt.encode(
            {"iat": now - 60, "exp": now + 540, "iss": app_id},
            private_key,
            algorithm="RS256",
        )
        response = httpx.post(
            f"{GITHUB_API}/app/installations/{installation_id}/access_tokens",
            headers={
                "Accept": "application/vnd.github+json",
                "Authorization": f"Bearer {app_jwt}",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            json={
                "repository_names": ["SILENT-SCORE"],
                "permissions": {"contents": "write", "pull_requests": "write"},
            },
            timeout=15.0,
        )
    except Exception as exc:
        raise RepositoryExecutorError("Could not obtain a scoped GitHub App installation token.") from exc
    if response.status_code not in (200, 201):
        raise RepositoryExecutorError(f"GitHub App token request failed with HTTP {response.status_code}.")
    try:
        token = response.json().get("token")
    except (ValueError, AttributeError) as exc:
        raise RepositoryExecutorError("GitHub returned an invalid installation-token response.") from exc
    if not isinstance(token, str) or not token:
        raise RepositoryExecutorError("GitHub returned an empty installation token.")
    return token


def _github_request(method: str, path: str, token: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    try:
        response = httpx.request(
            method,
            f"{GITHUB_API}{path}",
            headers={
                "Accept": "application/vnd.github+json",
                "Authorization": f"Bearer {token}",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "SILENT-AI-Repository-Executor",
            },
            json=payload,
            timeout=20.0,
        )
    except httpx.HTTPError as exc:
        raise RepositoryExecutorError(f"GitHub request failed for {method} {path}.") from exc
    if not 200 <= response.status_code < 300:
        raise RepositoryExecutorError(
            f"GitHub request failed for {method} {path} with HTTP {response.status_code}."
        )
    try:
        result = response.json()
    except ValueError as exc:
        raise RepositoryExecutorError(f"GitHub returned invalid JSON for {method} {path}.") from exc
    if not isinstance(result, dict):
        raise RepositoryExecutorError(f"GitHub returned an unexpected response for {method} {path}.")
    return result


def _validate_files(files: Sequence[Mapping[str, str]]) -> list[dict[str, str]]:
    if not 1 <= len(files) <= MAX_FILES:
        raise RepositoryPatchRejected(f"A patch must contain between 1 and {MAX_FILES} files.")
    validated: list[dict[str, str]] = []
    seen: set[str] = set()
    total_bytes = 0
    for item in files:
        path = item.get("path")
        content = item.get("content")
        if not isinstance(path, str) or not isinstance(content, str):
            raise RepositoryPatchRejected("Every patch file needs a path and text content.")
        if (
            not path
            or path.startswith("/")
            or "\\" in path
            or path != path.strip()
            or any(ord(char) < 32 for char in path)
            or any(part in {"", ".", ".."} for part in path.split("/"))
        ):
            raise RepositoryPatchRejected(f"Unsafe repository path: {path!r}.")
        if path not in _ALLOWED_EXACT and not path.startswith(_ALLOWED_PREFIXES):
            raise RepositoryPatchRejected(f"Path is outside the repository executor allowlist: {path}.")
        if path in _PROTECTED_PATHS:
            raise RepositoryPatchRejected(f"Protected governance file cannot be changed: {path}.")
        lowered = path.lower()
        if lowered.endswith((".pem", ".key", ".p12", ".pfx", ".sqlite", ".db")) or any(
            part.startswith(".env") for part in path.split("/")
        ):
            raise RepositoryPatchRejected("Credential and database files are not allowed.")
        if path in seen:
            raise RepositoryPatchRejected(f"Duplicate patch path: {path}.")
        if not content:
            raise RepositoryPatchRejected(f"Patch content cannot be empty: {path}.")
        size = len(content.encode("utf-8"))
        if size > MAX_FILE_BYTES:
            raise RepositoryPatchRejected(f"Patch file exceeds {MAX_FILE_BYTES} bytes: {path}.")
        total_bytes += size
        seen.add(path)
        validated.append({"path": path, "content": content})
    if total_bytes > MAX_PATCH_BYTES:
        raise RepositoryPatchRejected(f"Patch exceeds the total {MAX_PATCH_BYTES}-byte limit.")
    return sorted(validated, key=lambda item: item["path"])


def patch_digest(*, title: str, summary: str, files: Sequence[Mapping[str, str]]) -> str:
    validated = _validate_files(files)
    canonical = json.dumps(
        {"title": title.strip(), "summary": summary.strip(), "files": validated},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def create_draft_pull_request(*, title: str, summary: str, files: Sequence[Mapping[str, str]]) -> dict[str, Any]:
    title = title.strip()
    summary = summary.strip()
    if not title or len(title) > 120 or "\\n" in title or "\\r" in title:
        raise RepositoryPatchRejected("Pull request title must be 1–120 single-line characters.")
    if not summary or len(summary) > 12_000:
        raise RepositoryPatchRejected("Pull request summary must be 1–12,000 characters.")
    validated = _validate_files(files)
    digest = patch_digest(title=title, summary=summary, files=validated)
    branch = f"silent-ai/patch-{digest[:12]}-{secrets.token_hex(3)}"
    if not _BRANCH_RE.fullmatch(branch):
        raise RepositoryPatchRejected("Generated branch name failed validation.")

    token = _installation_token()
    repo_path = f"/repos/{REPOSITORY}"
    base_ref = _github_request("GET", f"{repo_path}/git/ref/heads/{BASE_BRANCH}", token)
    base_sha = base_ref.get("object", {}).get("sha")
    if not isinstance(base_sha, str) or not base_sha:
        raise RepositoryExecutorError("GitHub did not return the current base commit.")
    base_commit = _github_request("GET", f"{repo_path}/git/commits/{base_sha}", token)
    base_tree_sha = base_commit.get("tree", {}).get("sha")
    if not isinstance(base_tree_sha, str) or not base_tree_sha:
        raise RepositoryExecutorError("GitHub did not return the base tree.")

    tree_entries = []
    for item in validated:
        blob = _github_request(
            "POST", f"{repo_path}/git/blobs", token,
            {"content": item["content"], "encoding": "utf-8"},
        )
        blob_sha = blob.get("sha")
        if not isinstance(blob_sha, str) or not blob_sha:
            raise RepositoryExecutorError("GitHub did not create a patch blob.")
        tree_entries.append({"path": item["path"], "mode": "100644", "type": "blob", "sha": blob_sha})

    tree = _github_request(
        "POST", f"{repo_path}/git/trees", token,
        {"base_tree": base_tree_sha, "tree": tree_entries},
    )
    tree_sha = tree.get("sha")
    if not isinstance(tree_sha, str) or not tree_sha:
        raise RepositoryExecutorError("GitHub did not create the patch tree.")

    commit = _github_request(
        "POST", f"{repo_path}/git/commits", token,
        {"message": f"SILENT AI: {title}", "tree": tree_sha, "parents": [base_sha]},
    )
    commit_sha = commit.get("sha")
    if not isinstance(commit_sha, str) or not commit_sha:
        raise RepositoryExecutorError("GitHub did not create the patch commit.")

    _github_request(
        "POST", f"{repo_path}/git/refs", token,
        {"ref": f"refs/heads/{branch}", "sha": commit_sha},
    )
    pull = _github_request(
        "POST", f"{repo_path}/pulls", token,
        {
            "title": title,
            "body": (
                f"{summary}\n\n---\n"
                "Created by the SILENT AI draft-only repository executor.\n"
                f"Artifact SHA-256: {digest}"
            ),
            "head": branch,
            "base": BASE_BRANCH,
            "draft": True,
            "maintainer_can_modify": False,
        },
    )
    number = pull.get("number")
    url = pull.get("html_url")
    if not isinstance(number, int) or not isinstance(url, str):
        raise RepositoryExecutorError("GitHub returned an invalid pull-request result.")
    return {
        "number": number,
        "url": url,
        "title": title,
        "branch": branch,
        "base_branch": BASE_BRANCH,
        "base_sha": base_sha,
        "commit_sha": commit_sha,
        "draft": True,
        "files_changed": len(validated),
        "artifact_digest": f"sha256:{digest}",
    }
