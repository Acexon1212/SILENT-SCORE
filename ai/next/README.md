# SILENT AI — React frontend foundation

This is the isolated React + TypeScript + Vite implementation track for SILENT AI.

## Current state

- Responsive application shell with a mobile navigation drawer.
- Assistant, Research and Projects workspace modes.
- Session-only conversation UI and keyboard-friendly composer.
- Settings panel with honest model, memory and privacy status.
- No model provider, API, persistent storage or external actions are connected.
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

The main GitHub Pages workflow builds this app into `ai/next/dist/` before uploading the existing company website. After the feature is reviewed and merged, the compiled preview will be served at the `ai/next/dist/` path. The source folder is not itself a deployable static app.
