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

The liveness route is `GET /health`. The bounded chat route is `POST /api/v1/chat`.

## Model configuration

Set `SILENT_MODEL_API_KEY` in the backend process environment or deployment secret manager. The initial adapter targets OpenRouter's OpenAI-compatible Chat Completions API and defaults to `openrouter/free`.

The request sets OpenRouter's `provider.data_collection=deny` preference. This filters upstream endpoints that may store user data non-transiently; it does not mean every model endpoint is zero-retention. Review the selected model/provider policy before sending personal or sensitive content.

Do not put API keys in the React frontend, GitHub files, issue comments or chat messages. The example environment file contains blank placeholders only.

## Owner authentication foundation

Protected governance routes can use the `require_owner` dependency from
`app.governance.owner_auth`. Configure `SILENT_OWNER_TOKEN` only in the
backend secret manager. The dependency fails closed with HTTP 503 when the
secret is not configured and HTTP 401 for missing or invalid bearer tokens.
Never place this token in frontend code, source control, prompts or chat.

This is an authentication primitive, not yet a complete approval-management
system. Durable approval records, token rotation, audit events, recovery and
route-level integration remain subsequent work.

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
