# SILENT AI API

FastAPI application foundation for SILENT AI.

## Local setup

Requires Python 3.11 or newer.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
python -m pip install -e ".[dev]"
uvicorn app.main:app --reload
```

The liveness route is `GET /health`; `GET /ready` verifies that the configured governance audit store is reachable and its hash chain is valid. The bounded chat route is `POST /api/v1/chat`.

## Model configuration

Set `SILENT_MODEL_API_KEY` in the backend process environment or deployment secret manager. The initial adapter targets OpenRouter's OpenAI-compatible Chat Completions API and defaults to `openrouter/free`.

The request sets OpenRouter's `provider.data_collection=deny` preference. This filters upstream endpoints that may store user data non-transiently; it does not mean every model endpoint is zero-retention. Review the selected model/provider policy before sending personal or sensitive content.

Do not put API keys in the React frontend, GitHub files, issue comments or chat messages. The example environment file contains blank placeholders only.

## Owner authentication foundation

Protected governance routes use the `require_owner` dependency. Configure a high-entropy `SILENT_OWNER_TOKEN` only in the backend secret manager. The dependency fails closed with HTTP 503 when the secret is missing and HTTP 401 for missing or invalid bearer tokens.

### Governance audit storage

SQLite is the local development default. Production can use the Supabase backend by setting:

- `SILENT_AUDIT_BACKEND=supabase`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (legacy anon/public key; never a service-role key)
- `SILENT_AUDIT_API_SECRET` (independent high-entropy secret, backend only)
- `SILENT_OWNER_TOKEN`

The Supabase schema is isolated in the non-exposed `silent_private` schema. Public RPC wrappers require the separate audit-secret header, use a fixed search path, and only expose append/read/verify operations. The audit event table has RLS enabled, secret-gated SELECT/INSERT policies, no UPDATE/DELETE grants and an update/delete rejection trigger. `GET /ready` performs a live integrity check without exposing audit records or credentials. Public RPCs run as SECURITY INVOKER; the secret-check helper lives in the non-exposed schema. Hash chaining is serialized in PostgreSQL with an advisory transaction lock. Run `sql/silent_governance_audit.sql` when provisioning a new project; replace its secret-hash placeholder with SHA-256 of the configured audit API secret.

Never put these values in the frontend, source control, prompts or chat. Do not configure a service-role key in the application unless a later feature demonstrably requires it.

## Current limits

- No account authentication or per-user quotas yet.
- No rate limiting yet.
- No persistent conversation storage.
- No streaming, web search, files, memory or tools.
- Do not expose the API publicly until the privacy, rate-limit and abuse-control checkpoint is complete.

## Tests

```bash
pytest
```
