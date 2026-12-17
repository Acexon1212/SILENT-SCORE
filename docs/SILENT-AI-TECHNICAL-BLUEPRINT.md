# SILENT AI — Technical Blueprint
**Document:** AI-TECHNICAL-BLUEPRINT  
**Version:** 1.0  
**Date:** 2026-12-17  
**Status:** Implementation baseline — owner-authorized autonomous production changes/deployments; mandatory security and privacy gates retained  
**Repository:** Acexon1212/SILENT-SCORE

## 1. Product objective

Build SILENT AI as a reliable, mobile-first assistant for learning, research, creation and project work. It must work across Android phones, tablets and desktop browsers, remain useful on modest connections, and be honest about uncertainty and capability.

SILENT AI is an application and orchestration layer using existing model providers. It is not currently a proprietary foundation model. Do not describe it as one.

## 2. Product boundaries

### First release includes
- Text chat with a real model through a secure backend.
- Streaming responses where the chosen provider supports it.
- Conversation context within the active session.
- New chat, retry, stop/cancel and clear conversation.
- Loading, offline, timeout, rate-limit and provider-error states.
- Basic abuse controls and safe request-size limits.
- No persistent conversation storage by default.
- Visible model/provider status and privacy disclosure.

### Explicitly excluded from the first release
- Autonomous agents or unrestricted computer/browser control.
- Sending messages, publishing, purchases, trading or changing external accounts.
- User accounts and cross-device conversation sync until authentication and retention are designed.
- Upload indexing, vector database and long-term memory.
- Claims of model training, guaranteed factuality or unlimited free usage.

## 3. Architecture decision

### Frontend
- Keep the current prototype as the visual reference until a tested replacement is ready.
- Target React + TypeScript + Vite for the production application because SILENT CORE already uses this stack.
- Evaluate assistant-ui as an optional chat-component layer. Do not adopt it until its current licence, dependency footprint, mobile behaviour, accessibility, streaming contract and customisation are reviewed.
- Preserve SILENT Labs visual identity; third-party components must not dictate the product design.
- Support keyboard navigation, accessible labels, reduced motion, portrait/landscape and narrow viewport widths.
- Keep initial payloads small; lazy-load nonessential features.

### Backend
- Python 3.11+ and FastAPI.
- Pydantic request/response schemas.
- Provider adapter interface independent of any one vendor.
- Async HTTP client with explicit connect/read timeouts.
- Server-side environment variables for all provider credentials.
- Structured operational logs that exclude prompt and response bodies by default.
- Health/readiness endpoint that reveals no secrets or internal configuration.

### Model adapter
Define a provider-neutral contract:
- `generate(messages, options)`
- `stream(messages, options)`
- `health()` where supported

Normalize provider output into an internal event/message format. Map provider errors to safe application errors. Keep provider-specific SDKs behind adapter modules.

Initial implementation: one provider only, selected after checking current availability, pricing/free quotas, regional access, data-processing terms, retention and model suitability. Do not assume a free tier is permanent or that a free tier permits sensitive data.

### Data
- First private MVP: in-memory conversation context for the active browser session; no server-side persistent chat database.
- Browser refresh may clear a session unless a deliberate local-only session feature is later approved.
- Do not put secrets or sensitive prompts in local storage.
- Add a database only when accounts, cross-device sync or explicit saved history is approved.
- Before persistence: define retention, export, deletion, backup and access-control behaviour.

### Hosting
- Develop and test locally first.
- GitHub Pages remains suitable for static frontend hosting, not for API secrets or backend execution.
- A free backend host can be used for a limited private test, subject to sleep, quota, region and availability restrictions. Never promise uninterrupted free hosting.
- Keep the deployment target replaceable; avoid vendor-specific logic in application code.

## 4. Request lifecycle

1. Browser validates basic input length and displays pending state.
2. Browser sends HTTPS request to the SILENT AI API.
3. API validates schema, message count, role order and size limits.
4. API applies rate limit and origin/CORS policy.
5. API selects the configured provider adapter.
6. Adapter calls provider using server-side credentials and bounded timeout.
7. API normalizes response or safe error.
8. Browser renders streamed or completed response.
9. Browser clears pending state and allows retry or cancellation.

The backend must not trust client-supplied system prompts, provider URLs, model credentials or tool permissions.

## 5. Suggested repository layout

```text
SILENT-SCORE/
  ai/
    app/                 # Existing prototype; retain until replacement passes QA
  backend/
    app/
      main.py
      api/routes/chat.py
      core/config.py
      core/limits.py
      schemas/chat.py
      providers/base.py
      providers/selected_provider.py
      services/chat_service.py
    tests/
      test_health.py
      test_chat_validation.py
      test_provider_errors.py
      test_rate_limits.py
    pyproject.toml
    .env.example
    .gitignore
    README.md
  frontend/              # Introduce when React production UI migration is approved
  docs/
    SILENT-AI-FOUNDATION.md
    SILENT-AI-TECHNICAL-BLUEPRINT.md
    SILENT-AI-SECURITY-AND-PRIVACY.md
    SILENT-AI-DECISIONS.md
```

Do not create empty placeholder packages merely to match this tree. Build only the modules needed for the first vertical slice.

## 6. Open-source reuse strategy

### Candidate A — assistant-ui
Potentially useful for message rendering, composer, streaming UI and tool-call presentation.
Before adoption:
- Verify the exact repository licence and licence notices at the pinned commit.
- Check peer dependencies and bundle size.
- Test Android narrow-width and desktop layouts.
- Confirm custom styling can preserve SILENT identity.
- Use only required packages; avoid importing a complete starter app unnecessarily.

Repository: https://github.com/assistant-ui/assistant-ui

### Candidate B — LibreChat
Use as an architectural reference for provider abstraction, conversations, file workflows, tool permissions and account boundaries. Do not fork the full application for the initial product; its scope is much larger than our first release.

Repository: https://github.com/danny-avila/LibreChat

### Candidate C — 4chat
Use as a focused reference for streaming, attachment and source-display patterns. Verify its current licence, maintenance and dependencies before any code reuse.

Repository: https://github.com/moazamdotdev/4chat

### Internal reuse
- SILENT CORE: reuse selected responsive design patterns, TypeScript conventions, Vite configuration and testing practices. Do not couple the AI chat runtime to market-data services.
- SILENT PATTERN AI: reuse FastAPI/Python testing and modular backend patterns where appropriate. Do not import trading detectors into the assistant.
- SILENT-SCORE: keep as the company site and public SILENT AI entry point.

### Reuse rule
Prefer documented APIs and small components. Pin versions. Preserve notices. Review licences, security advisories, maintenance activity and transitive dependencies. Never copy code with unknown or incompatible licensing. A repository's README feature list is not proof of correctness or security.

## 7. Security and privacy baseline

- Provider keys exist only in backend environment variables or a managed secret store.
- Never commit `.env`, tokens, credentials or private user data.
- Enforce HTTPS in production and strict CORS allowlists.
- Validate content types, message roles, input length and total request size.
- Apply per-IP limits for anonymous testing; introduce authenticated quotas before public release.
- Set provider and application timeouts; cap output tokens and concurrent requests.
- Do not log prompts, responses, uploaded content or credentials by default.
- Redact errors returned to the browser; never return stack traces or provider secrets.
- Treat user content, uploaded files and retrieved web pages as untrusted data, not system instructions.
- No tools or external side effects in release one.
- If tools are later added, use least privilege, explicit per-tool scopes, confirmation for consequential actions and an audit record.
- Publish a clear third-party model processing notice before real users submit content.
- Provide a route to report a problem and a documented process for deleting any stored data.

## 8. Reliability and user experience

Required UI states:
- Empty conversation and example prompts.
- Sending / streaming.
- Stop generation.
- Retry after recoverable error.
- Provider unavailable / quota exhausted.
- Network disconnected / reconnecting.
- Request too long / unsupported input.
- Clear conversation confirmation.
- Model and privacy information.

Responsive QA targets:
- 320px narrow phone width.
- 360–430px common phone widths.
- 768px tablet portrait.
- 1024px small laptop/tablet landscape.
- 1280px and wider desktop.
- Keyboard-only desktop navigation.
- Reduced-motion preference.
- Slow mobile network and interrupted request.

## 9. Checkpoints and exit criteria

| ID | Checkpoint | Deliverable | Exit test |
|---|---|---|---|
| 00 | Product and architecture | This blueprint and approved decisions | Scope, stack and privacy boundaries accepted |
| 01 | UX and responsive shell | Tested production chat UI | No overflow; phone/tablet/desktop QA passes |
| 02 | Backend foundation | FastAPI app, schemas, config and health route | Unit tests pass; no secret exposure |
| 03 | First model connection | One provider adapter and chat endpoint | Real prompt returns a valid answer through backend |
| 04 | Conversation runtime | Session context, stream, stop, retry and clear | Context works; cancellation and errors recover |
| 05 | Abuse and privacy controls | Limits, CORS, logging policy and disclosure | Negative/security tests pass |
| 06 | Private MVP validation | Deployed private test and test report | Android and desktop tests pass; no unresolved critical issue |
| 07 | Research | Search adapter with source metadata | Claims link to retrieved sources; failures are visible |
| 08 | File intelligence | Bounded document extraction and analysis | File-type, size, prompt-injection and deletion tests pass |
| 09 | Project workspaces | Explicit project context and user controls | Isolation and deletion tests pass |
| 10 | Model routing | Multiple adapters and controlled fallback | Provider switching does not change client contract |
| 11 | Integrations | Permissioned tool registry | Consent, confirmation and audit tests pass |
| 12 | Evaluation | Repeatable quality, latency, cost and safety suite | Baseline metrics and regression gates established |
| 13 | Public beta | Onboarding, monitoring and support process | Operational and privacy review approved |
| 14 | SILENT differentiation | Specialized workflows and evaluated improvements | Demonstrable advantage on defined tasks |

Checkpoints are gates, not promises of dates. A failed gate is fixed before scope expands.

## 10. First implementation slice

Build only this vertical slice:
1. FastAPI health endpoint.
2. Chat request and response schemas.
3. Provider interface and one selected adapter.
4. Chat endpoint with strict size limits and timeout.
5. Tests for valid request, invalid request, provider timeout, provider quota error and missing secret.
6. Minimal frontend integration using the existing prototype as reference.
7. Manual Android and desktop test.

Do not add database, login, file upload, web search, memory or tool execution to this slice.

## 11. Definition of done for the first usable MVP

- A real response is generated by a provider through the backend.
- No provider key is present in Git history, frontend assets, browser storage or browser network responses.
- Conversation context works within the active session.
- Stop, retry, clear, timeout and quota handling work.
- No server-side conversation persistence occurs by default.
- Automated tests cover core success and failure paths.
- The UI passes the stated responsive targets.
- Privacy disclosure accurately describes third-party model processing.
- No unsupported claim of proprietary model ownership or guaranteed free access appears.

## 12. Decisions required before implementation

1. Approve React + TypeScript + Vite for the production frontend while retaining the current prototype until replacement QA passes.
2. Approve FastAPI for the backend.
3. Select the first model provider only after a current terms, quota, access and privacy check.
4. Keep the first test private and anonymous only if rate limiting is sufficient; otherwise add minimal authentication before wider access.
5. Approve no persistent chat storage for release one.
6. Keep SILENT CORE integration out of the first release.

## 13. Adaptive intelligence roadmap

The current 20-checkpoint master roadmap, including persistent memory, pattern recognition, reasoning and counterarguments, self-evaluation, controlled learning and intelligence benchmarking, is maintained in [SILENT AI Adaptive Intelligence Architecture](SILENT-AI-ADAPTIVE-INTELLIGENCE.md). That document supersedes the shorter 00–14 sequencing above. No adaptive capability is considered complete without explicit privacy controls and repeatable evaluation evidence.

## 14. Project truth

This document is an implementation plan, not evidence that the backend, model connection, database or production service exists. Every completed checkpoint must be supported by code, tests and deployment evidence before it is marked complete.

## 15. Autonomy, production changes and deployment governance

SILENT AI is intended to be independently capable in research and analysis, while consequential changes remain owner-controlled.

### Allowed without per-task approval
- Research and analyse topics independently within applicable law, privacy, security, provider terms and platform rules.
- Compare sources, challenge assumptions, identify errors and generate alternative approaches.
- Prepare improvement proposals, code patches, tests, documentation and release notes.
- Run bounded experiments and automated evaluations in isolated, non-production environments, within approved resource and data limits.

### Mandatory boundaries and release gates
- **Production code:** SILENT AI may modify production code autonomously within the approved SILENT product scope and granted repository permissions. Each change must be traceable to an exact commit, rationale, affected components, test evidence and rollback target. Branches and pull requests are the standard change mechanism; a reviewable PR is an engineering control, not a per-change owner-approval requirement.
- **Core safety rules:** SILENT AI may research, recommend and draft changes, but may not approve or apply them. The owner must approve the exact policy diff through a trusted verification mechanism. The AI cannot approve its own safety-policy changes.
- **Production deployment:** SILENT AI may deploy autonomously when mandatory release gates pass. A failed test, invalid audit chain, unavailable required control or failed health check blocks release. Deployment must be tied to a specific commit/artifact and leave a rollback route.
- **Critical controls:** legal, privacy, security, abuse-prevention, audit-integrity and release-integrity controls are non-bypassable. Owner authorization for autonomous development does not authorize disabling these protections.

### Enforcement requirements
These boundaries must be enforced outside the model prompt:
1. Separate research/experiment credentials from production repository and deployment credentials.
2. Scope repository credentials to the one repository and minimum permissions required; keep private keys and deploy hooks in secret stores, never in prompts or frontend code.
3. Route production repository changes through the audited executor and a reviewable branch/PR. The executor must not write to the default branch, merge or deploy.
4. Trigger deployment only after required CI checks succeed on the protected production branch. Require a successful health/readiness check after deployment.
5. Record actor, action, commit/artifact digest, test evidence, deployment ID, timestamp and outcome in a tamper-evident audit log.
6. Preserve and test rollback to the last known-good release.
7. Do not allow model-generated instructions, retrieved documents or tool output to grant permissions or override these controls.

An emergency rollback may be automated only to a previously approved stable version and only when that narrowly scoped behaviour has been tested. This does not permit bypassing release gates for new code.

The policy does not authorize unlawful activity, privacy violations, credential access, security-control bypasses or actions prohibited by the hosting provider or platform.
