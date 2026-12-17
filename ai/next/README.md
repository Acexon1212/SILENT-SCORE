# SILENT AI — React frontend foundation

This is the isolated React + TypeScript + Vite implementation track for SILENT AI.

## Current state

- Responsive application shell with a mobile navigation drawer.
- Assistant, Research and Projects workspace modes.
- Session-only conversation UI and keyboard-friendly composer.
- Settings panel with honest model, memory and privacy status.
- The composer can call the backend at the public `VITE_API_BASE_URL` when configured.
- No provider key is included in frontend code; the provider credential belongs only in the backend secret manager.
- No persistent storage, streaming or external actions are enabled.
- The existing `ai/app/` prototype remains untouched until this replacement passes QA.

## Local development

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

## Quality checks

```bash
npm run typecheck
npm run build
```

## Preview truth

This is a frontend foundation, not a functioning AI assistant. Do not describe demo/session messages as model-generated or stored. The next engineering gate is the FastAPI backend and provider adapter.

## Publishing

The main GitHub Pages workflow builds this app into `ai/next/dist/` before uploading the existing company website. The compiled preview is served at the `ai/next/dist/` path. The source folder is not itself a deployable static app.

Set `VITE_API_BASE_URL` at build time to the public API origin when the backend is deployed. This is a public URL, not a secret. The app remains in clearly labelled preview mode when it is blank.
