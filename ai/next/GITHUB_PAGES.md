# SILENT AI GitHub Pages build

The frontend is published from the repository-root Pages artifact at:

`/SILENT-SCORE/ai/next/dist/`

The Pages workflow must build Vite with:

`npm run build -- --base=/SILENT-SCORE/ai/next/dist/`

Without this base path, Vite emits root-relative asset URLs such as `/assets/index-*.js`. Those URLs do not resolve from the nested published app directory and can produce a blank screen.

The frontend CI workflow validates TypeScript and the production build. The Pages deployment workflow publishes the built `ai/next/dist/` directory as part of the Pages artifact.
