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

The private-key environment value can contain actual line breaks; if using an escaped value, use literal backslash-n separators. The API endpoint remains fail-closed with HTTP 503 until all three values are valid.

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
artifact digest. Backend CI for code commit `fad7b05c76685b10361f5d100744546363812fe4` passed with 67 tests. Review, merge, and deployment remain distinct actions. No
owner token or GitHub App private key is included in endpoint responses.

## Release-gate blocker

The Render service was observed with Auto-Deploy set to **On Commit**. This
allows a production deployment to begin as soon as a commit reaches `main`,
before GitHub Actions has completed. The owner must change the existing
service's setting before merging this PR:

1. Open the [silent-ai-api Render service](https://dashboard.render.com/web/srv-dchs2ek0916s73ecbo90).
2. Open **Settings** and locate **Auto-Deploy**.
3. Select **After CI Checks Pass** and save.

Render's native mode waits for repository CI checks to complete and proceeds
only when they pass. This removes the need for a deploy-hook URL or an extra
GitHub Actions secret. Do not leave the service on **On Commit**.

The backend test workflow runs on pull requests and pushes to `main`. Once
the PR is merged, the main-branch run supplies the checks Render waits for.
Keep production releases tied to that tested commit and verify the deployed
service's readiness after the release.

This setting must be changed by the owner in Render because the connected
Render management interface currently supports inspecting the service, not
changing its Auto-Deploy mode. The repository PR remains unmerged and the live
backend remains on its previous deployed revision.
