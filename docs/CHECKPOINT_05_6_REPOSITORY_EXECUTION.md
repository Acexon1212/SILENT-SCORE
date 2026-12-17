# Checkpoint 05.6 — Governed repository execution

## Scope delivered in code

The repository executor is designed for one repository only:
`Acexon1212/SILENT-SCORE`. It uses a GitHub App installation token scoped to
that repository, with only **Contents: read/write** and **Pull requests:
read/write** permissions. Tokens are short-lived and requested for the
`SILENT-SCORE` repository only.

The owner-protected endpoint
`POST /api/v1/admin/repository/pull-requests` records a governance audit
decision before it creates a branch, commit, and **draft** pull request.
Every proposed patch is checked against a path allowlist, file count and size
limits, and duplicate-path checks. The executor cannot merge or deploy.

The executor rejects edits to the core safety policy, owner authentication,
audit storage, governance runtime, and itself. It also cannot modify
`.github/workflows`, deployment files, frontend code, or files outside the
approved research/analysis modules under `backend/app/research/` and `backend/app/analysis/`, backend tests and docs. Safety-policy changes remain proposal-only.

## Required GitHub App installation

This runtime feature stays disabled until the owner completes the following
setup:

1. Create a GitHub App under the repository owner's GitHub account.
2. Set repository permissions to **Contents: Read and write** and
   **Pull requests: Read and write**. Leave all other optional permissions
   disabled; GitHub's required Metadata read access is automatic.
3. Install the App on **only** `Acexon1212/SILENT-SCORE`.
4. Generate a private key and record the App ID and installation ID.
5. Add these values to the Render service environment. Never put the private
   key in the repository, source code, chat, or a client application:
   - `SILENT_GITHUB_APP_ID`
   - `SILENT_GITHUB_INSTALLATION_ID`
   - `SILENT_GITHUB_APP_PRIVATE_KEY`

The private-key environment value may be pasted with real newlines or escaped
`\\\n` newlines. The API endpoint remains fail-closed with HTTP 503 until all
three values are valid.

## Owner request

Send the request to the backend with an Authorization bearer token using the
existing owner token. Example JSON:

```json
{
  "title": "Add a research module",
  "summary": "Describe the intended patch and its tests.",
  "files": [
    {
      "path": "backend/app/research/example.py",
      "content": "VALUE = 1\n"
    }
  ]
}
```

Endpoint:
`https://silent-ai-api.onrender.com/api/v1/admin/repository/pull-requests`

The response includes a draft PR URL, branch, base commit, patch commit, and
artifact digest. Backend CI for code commit `f896e9be1a75bb1ceb57442acee2017225c03c50` passed with 70 tests. Review, merge, and deployment remain distinct actions. No
owner token or GitHub App private key is included in endpoint responses.

## Release-gate blocker

The Render service was observed with automatic deployment configured for
**every commit**. That permits a production deploy to start before GitHub
Actions has finished. Before merging code that relies on the CI-gated release
path, the owner must:

1. Turn off Render's **Auto-Deploy** for the `silent-ai-api` service.
2. Create a Render Deploy Hook for that service.
3. Add its URL as the GitHub Actions repository secret
   `RENDER_DEPLOY_HOOK_URL`.

The repository now contains a deployment workflow that runs only after the
main-branch backend checks complete successfully. It requires the
`RENDER_DEPLOY_HOOK_URL` GitHub Actions secret and fails closed when it is
missing. It does not check out or execute pull-request code.

The workflow is not yet safe to activate while Render Auto-Deploy remains set
to every commit. The owner must turn off Render Auto-Deploy before merging this
PR, then add the Deploy Hook URL as the repository secret. Until both actions
are completed, the repository's current Render auto-deploy setting remains a
release-gate bypass.
