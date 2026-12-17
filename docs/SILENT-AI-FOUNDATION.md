# SILENT AI — Product Foundation

**Status:** Concept / product specification  
**Owner:** SILENT Labs  
**Version:** 0.1  
**Date:** 2026-12-17

## Product definition

SILENT AI is a planned assistant product. Its first job is to help users think, learn, research, create and complete structured digital work. It should be calm, direct, transparent about uncertainty and useful on modest mobile devices.

It is a product built around AI models and workflows. It is not currently a proprietary foundation model, and the project must not claim otherwise.

## Initial use cases

- Step-by-step explanations and tutoring.
- Research summaries with traceable sources when web research is enabled.
- Drafting and editing practical documents.
- Code explanation, debugging and prototype planning.
- Project workspaces with user-controlled context.
- Later: approved integrations with SILENT products such as SILENT CORE.

Do not start with autonomous agents, financial execution, unrestricted browser actions or high-stakes decision automation.

## MVP requirements

1. Responsive mobile-first chat interface.
2. User messages sent to a backend endpoint.
3. Model requests routed through a provider adapter.
4. Provider API keys remain server-side, never in browser JavaScript or public repositories.
5. Clear loading, timeout, provider error and rate-limit states.
6. User can clear a conversation.
7. Explain that model outputs can be wrong and should be checked.
8. Request limits and basic abuse protection.
9. No conversation persistence by default until a retention policy exists.
10. Visible privacy notice and a way to report problems.

### MVP must not

- Claim to train or own a frontier foundation model.
- Expose API keys in frontend code.
- Automatically send emails, publish content, trade, spend money or alter external accounts.
- Store sensitive personal data or secrets.
- Present generated content as verified fact without evidence.

## Architecture

    Mobile / Desktop Web App (PWA-ready)
                  |
                  v
           HTTPS Application API
                  |
       Authentication / validation / limits
                  |
                  v
           Model Provider Adapter
              /             \
       Hosted model API    Local model (later)
                  |
                  v
          Response normalization
                  |
                  v
           Client conversation UI

Future additions after MVP validation:
- Retrieval for user-uploaded documents.
- Optional project memory with explicit user controls.
- Search adapter that returns source URLs and publication metadata.
- Tool registry with per-tool permissions and confirmation for consequential actions.
- Evaluation harness for factuality, usefulness, latency, cost and safety.

## Suggested technology choices

- Frontend: semantic HTML/CSS/JavaScript first; PWA manifest and service worker when stable.
- Backend: Python FastAPI or Node.js/Express. Select one, not both, for the first MVP.
- Model access: provider adapter with a server-side secret.
- Data: no persistent chat database initially. Add PostgreSQL only when a concrete feature requires it.
- Hosting: local development first. A free backend tier may be used for testing, but quotas, sleeping and availability can change.
- Testing: request validation, provider errors, rate limiting and privacy-sensitive paths.

No model provider is locked in. Compare current free allowances, terms, data handling, latency and availability immediately before selection.

## Security and privacy baseline

- Never commit secrets or environment files.
- Use environment variables for backend credentials.
- Validate and limit request size.
- Apply appropriate per-user or per-IP rate limits.
- Use HTTPS in production.
- Do not log full prompts or responses by default.
- Avoid collecting personal information unless required.
- Disclose third-party model processing.
- Treat retrieved documents and web pages as untrusted input, not instructions.
- Require user confirmation before external actions that change data, send messages or spend money.
- Document deletion before introducing persistent conversation storage.

## Development stages

### Stage 0 — Specification and UX
Approve target user, workflows and visual design. Define empty, loading, error and offline states. Create test prompts and expected behaviours.

### Stage 1 — Frontend prototype
Build the responsive chat shell, message composer, conversation area, model status and settings. Use clearly labelled mock responses only for interface testing. Do not imply the prototype is connected to a real model.

### Stage 2 — Secure model MVP
Implement one backend endpoint and one model provider through the adapter. Keep credentials server-side. Add limits, timeouts and error handling. Test mobile performance and provider failure.

### Stage 3 — Research and project workflows
Add source-grounded research, document context and user-controlled project memory. Evaluate retrieval quality and privacy before enabling storage.

### Stage 4 — Differentiation
Add SILENT-specific workflows and approved integrations. Build an evaluation dataset from consented, non-sensitive examples. Consider fine-tuning or specialised models only if tests show measurable benefit.

## Acceptance criteria for the first usable MVP

- Works on a typical Android phone and desktop browser.
- No secret appears in client assets, repository history or network responses.
- User can send a message and receive a model response through the backend.
- Provider timeout and rate-limit errors are visible and recoverable.
- Conversation is not persisted unless the user explicitly enables a documented feature.
- No external actions occur without confirmation.
- Basic automated tests cover critical backend paths.

## Open decisions before implementation

1. Choose the first model provider after checking current terms and available allowance.
2. Choose FastAPI or Node.js for the backend.
3. Decide whether sign-in is necessary for the first private test; prefer no account if safe rate limiting is possible.
4. Approve privacy and retention policy before storing conversations.
5. Confirm whether first MVP is standalone or a SILENT CORE research companion. Recommended sequence: standalone assistant shell first, then optional CORE integration.

## Project truth

As of this version, SILENT AI is a planned product direction. No proprietary model, production assistant backend, user database or live AI service is claimed to exist. This document is the foundation for building and validating the product in small, affordable stages.
