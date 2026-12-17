# SILENT AI — Initial Model Provider Decision
**Date:** 2026-12-17  
**Status:** Initial prototype choice; review before public release

## Decision

Use OpenRouter as the first provider adapter, with the `openrouter/free` model router as the initial zero-inference-cost option. Keep the application interface provider-neutral so it can be replaced without changing the frontend.

## Why this is the current choice

- OpenRouter exposes an OpenAI-compatible Chat Completions API, reducing integration work.
- Its current free-model catalogue includes multiple free variants and an automatic free-model router.
- The published free-variant limit is currently 20 requests per minute and 50 requests per day for accounts that have not purchased credits. Limits and available models can change.
- A server-side provider adapter means the key never needs to enter browser code.
- The request can set `provider.data_collection: "deny"` to exclude providers marked as collecting user data non-transiently.

## Privacy qualification

OpenRouter says it does not use API inputs or outputs for its own model training. However, prompts are sent to the selected underlying model provider, whose own terms and data practices may differ. `data_collection: "deny"` is not identical to Zero Data Retention. Do not send sensitive information until the specific model endpoint's current policy has been checked.

## Configuration

- API base: `https://openrouter.ai/api/v1`
- Endpoint: `/chat/completions`
- Default model: `openrouter/free`
- Secret: `SILENT_MODEL_API_KEY` (backend environment only)
- Model override: `SILENT_MODEL_ID` (backend environment only)

The current adapter uses non-streaming requests and a bounded output length. Streaming and controlled fallback are later improvements.

## Limitations and fallback

Free capacity is shared, rate-limited and not guaranteed. A free model can become unavailable, be removed, or change. The router may choose different underlying models between requests, so response quality may vary. The API currently returns a clear unavailable response rather than silently switching to paid models.

Do not add automatic paid fallback. Any paid provider requires an explicit budget decision.

## Official references

- Free models and limits: https://openrouter.ai/collections/free-models
- Free pricing: https://openrouter.ai/pricing
- Privacy policy: https://openrouter.ai/privacy
- Provider selection and data collection filter: https://openrouter.ai/docs/guides/routing/provider-selection
- Zero Data Retention: https://openrouter.ai/docs/guides/features/zdr
