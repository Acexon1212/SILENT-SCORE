from __future__ import annotations

import pytest

from app.governance import repository_executor as executor


def test_patch_digest_is_stable_for_file_order() -> None:
    first = [
        {"path": "backend/app/research/alpha.py", "content": "alpha = 1\n"},
        {"path": "backend/tests/test_alpha.py", "content": "def test_alpha(): pass\n"},
    ]
    second = list(reversed(first))
    assert executor.patch_digest(title="Add alpha", summary="A test patch", files=first) == (
        executor.patch_digest(title="Add alpha", summary="A test patch", files=second)
    )


@pytest.mark.parametrize(
    "path",
    [
        "../../outside.py",
        "/etc/passwd",
        "backend/app/../secrets.py",
        "backend/app/.env",
        ".github/workflows/ci.yml",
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
        "backend/app/other_module.py",
    ],
)
def test_patch_rejects_unsafe_or_protected_paths(path: str) -> None:
    with pytest.raises(executor.RepositoryPatchRejected):
        executor.patch_digest(
            title="Blocked patch",
            summary="This should be rejected.",
            files=[{"path": path, "content": "unsafe = True\n"}],
        )


def test_patch_rejects_duplicate_paths() -> None:
    with pytest.raises(executor.RepositoryPatchRejected, match="Duplicate"):
        executor.patch_digest(
            title="Duplicate",
            summary="Duplicate file path.",
            files=[
                {"path": "backend/app/research/a.py", "content": "a = 1\n"},
                {"path": "backend/app/research/a.py", "content": "a = 2\n"},
            ],
        )


def test_patch_rejects_total_size_over_limit() -> None:
    with pytest.raises(executor.RepositoryPatchRejected, match="total"):
        executor.patch_digest(
            title="Large patch",
            summary="Over size limit.",
            files=[
                {"path": f"backend/app/research/file_{index}.py", "content": "x" * 50_000}
                for index in range(4)
            ],
        )


def test_github_app_configuration_fails_closed(monkeypatch) -> None:
    monkeypatch.delenv("SILENT_GITHUB_APP_ID", raising=False)
    monkeypatch.delenv("SILENT_GITHUB_INSTALLATION_ID", raising=False)
    monkeypatch.delenv("SILENT_GITHUB_APP_PRIVATE_KEY", raising=False)
    with pytest.raises(executor.RepositoryExecutorNotConfigured):
        executor._installation_token()


def test_executor_builds_a_draft_pr_without_touching_main(monkeypatch) -> None:
    calls: list[tuple[str, str, dict | None]] = []
    monkeypatch.setattr(executor, "_installation_token", lambda: "temporary-installation-token")

    def fake_request(method: str, path: str, token: str, payload=None):
        assert token == "temporary-installation-token"
        calls.append((method, path, payload))
        if method == "GET" and path.endswith("/git/ref/heads/main"):
            return {"object": {"sha": "base-commit"}}
        if method == "GET" and path.endswith("/git/commits/base-commit"):
            return {"tree": {"sha": "base-tree"}}
        if method == "POST" and path.endswith("/git/blobs"):
            return {"sha": "blob-1"}
        if method == "POST" and path.endswith("/git/trees"):
            return {"sha": "patch-tree"}
        if method == "POST" and path.endswith("/git/commits"):
            return {"sha": "patch-commit"}
        if method == "POST" and path.endswith("/git/refs"):
            return {"ref": "refs/heads/silent-ai/patch"}
        if method == "POST" and path.endswith("/pulls"):
            return {
                "number": 12,
                "html_url": "https://github.com/Acexon1212/SILENT-SCORE/pull/12",
            }
        raise AssertionError(f"Unexpected GitHub request: {method} {path}")

    monkeypatch.setattr(executor, "_github_request", fake_request)
    result = executor.create_draft_pull_request(
        title="Add research module",
        summary="Adds a small research helper and tests.",
        files=[{"path": "backend/app/research/market_notes.py", "content": "VALUE = 1\n"}],
    )

    assert result["number"] == 12
    assert result["draft"] is True
    assert result["base_branch"] == "main"
    assert result["commit_sha"] == "patch-commit"
    assert result["artifact_digest"].startswith("sha256:")
    assert calls[-1][1].endswith("/pulls")
    assert calls[-1][2]["draft"] is True
    assert calls[-1][2]["base"] == "main"
    assert calls[-1][2]["head"].startswith("silent-ai/patch-")
    ref_creation = next(call for call in calls if call[0] == "POST" and call[1].endswith("/git/refs"))
    assert ref_creation[2]["ref"].startswith("refs/heads/silent-ai/patch-")


def test_executor_limits_file_count() -> None:
    files = [
        {"path": f"backend/app/research/file_{index}.py", "content": "VALUE = 1\n"}
        for index in range(executor.MAX_FILES + 1)
    ]
    with pytest.raises(executor.RepositoryPatchRejected, match="between"):
        executor.patch_digest(title="Too many", summary="Too many files.", files=files)


def test_installation_token_is_scoped_to_one_repository(monkeypatch) -> None:
    captured = {}

    monkeypatch.setenv("SILENT_GITHUB_APP_ID", "12345")
    monkeypatch.setenv("SILENT_GITHUB_INSTALLATION_ID", "67890")
    monkeypatch.setenv(
        "SILENT_GITHUB_APP_PRIVATE_KEY",
        "-----BEGIN PRIVATE KEY-----\\nfixture\\n-----END PRIVATE KEY-----",
    )

    def fake_encode(claims, private_key, algorithm):
        captured["claims"] = claims
        captured["algorithm"] = algorithm
        return "signed-app-jwt"

    class FakeResponse:
        status_code = 201

        @staticmethod
        def json():
            return {"token": "short-lived-installation-token"}

    def fake_post(url, headers, json, timeout):
        captured["url"] = url
        captured["headers"] = headers
        captured["payload"] = json
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(executor.jwt, "encode", fake_encode)
    monkeypatch.setattr(executor.httpx, "post", fake_post)

    token = executor._installation_token()

    assert token == "short-lived-installation-token"
    assert captured["claims"]["iss"] == "12345"
    assert captured["algorithm"] == "RS256"
    assert captured["payload"]["repository_names"] == ["SILENT-SCORE"]
    assert captured["payload"]["permissions"] == {
        "contents": "write",
        "pull_requests": "write",
    }
    assert "67890/access_tokens" in captured["url"]


def test_pull_request_title_must_be_single_line(monkeypatch) -> None:
    with pytest.raises(executor.RepositoryPatchRejected, match="single-line"):
        executor.create_draft_pull_request(
            title="Unsafe title\\nsecond line",
            summary="The title must stay on one line.",
            files=[{"path": "backend/app/research/example.py", "content": "VALUE = 1\\n"}],
        )



def test_patch_allows_only_documented_working_areas() -> None:
    digest = executor.patch_digest(
        title="Research patch",
        summary="Touches only the intended research and documentation scopes.",
        files=[
            {"path": "backend/app/research/notes.py", "content": "NOTES = True\\n"},
            {"path": "backend/app/analysis/signals.py", "content": "SIGNALS = True\\n"},
            {"path": "backend/tests/test_notes.py", "content": "def test_notes(): pass\\n"},
            {"path": "docs/notes.md", "content": "# Notes\\n"},
            {"path": "README.md", "content": "# SILENT Labs\\n"},
        ],
    )
    assert len(digest) == 64
