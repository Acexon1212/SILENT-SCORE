# Silent SCORE · Sports Intelligence

A no-cost-by-default multi-sport research dashboard. The company/organization brand in the interface is **Silent SCORE**; the product is its **Sports Intelligence** workspace. The approved optional live pilot uses The Odds API for selected football/soccer, basketball and tennis competitions, with other bookmakers and one selected provider region.

> **Scope boundary:** this is not fulfillment of the original six-sport SportyBet + football.com request. Darts, snooker, table tennis, SportyBet, football.com and any Nigeria-specific bookmaker market remain uncovered. Without a private API key, all demo fixtures/prices remain synthetic. Live-provider odds are fetched only from competitions the user selects; don't redistribute raw data or publish an exposed proxy. Model probabilities are uncalibrated estimates—not advice, certainty, or evidence of profit.

## Public Android demo

The GitHub Pages workflow publishes a static, public, demo-only copy for opening in a phone browser. It contains only the dashboard HTML, CSS and browser modules; it excludes the Node proxy, `.env`, `.env.example` and all API credentials. The published build explicitly disables provider requests and labels all fixture/price examples as synthetic. Live odds are not included in this public demo.

## Run the dashboard and optional live feed

Requirements: Node.js 18+ (no runtime npm packages). Live data also requires a user-registered The Odds API key and currently available plan/credits. The provider advertised a free Starter allowance of 500 credits/month during the feasibility review; verify current plan limits and terms before use.

```bash
cp .env.example .env
# Edit .env locally and set THE_ODDS_API_KEY to your private key.
npm start
```

Open `http://localhost:4173`. Keep the `.env` file private: it is git-ignored, read only by the Node server, and the key is never sent to browser code. When a key is configured, the dashboard loads the provider's competition catalog after startup; choose a region and specific competitions, then click **Sync selected fixtures & odds**. A sync requests one h2h market for a maximum of 20 selected competitions in one region. Credit estimates are approximate; provider quota headers and your account dashboard are authoritative. Identical requests are cached server-side for 15 minutes; the catalog is cached for 12 hours. There is no background polling, so refreshes are user-triggered and do not silently consume credits. The selected competitions/region are saved in browser storage, but live events are fetched again after a page reload.

The provider's supported bookmaker regions do not include a Nigeria-specific region. Choosing EU, UK, US or Australia is not a statement that its listed books are available to a Nigerian user. The key proxy is intended for a private local instance; don't expose the server to untrusted users without adding authentication, rate limits and deployment-specific security.

To run the model and QA tests:

```bash
npm test
```

Custom events, historical backtest rows and live competition/region preferences are saved to this browser's `localStorage`. API keys and fetched live events are not stored there. CSV files are read locally, not uploaded. Clearing browser storage removes these records and saved preferences.

## Sports in this prototype

- Football
- Basketball
- Tennis
- Snooker
- Table tennis
- Darts

The dashboard has cross-sport signal ranking and sport filters. All six sports include synthetic samples for demonstrating the calculations; those samples are **not current fixtures**. When a key is configured, selected competitions from the approved three-sport provider pilot are fetched into a separate live-data list. “All competitions” means all competitions in the selected provider catalog/imports—not every competition at either requested bookmaker.

## Analysis currently implemented

### Shared signals

- Market-implied probability with proportional overround removal: `raw = 1 / decimal odds`, then normalize a complete outcome set to sum to one.
- Average normalized market probabilities across complete manually supplied price sets and individual The Odds API bookmaker quotes (only for a matching complete h2h winner market).
- Explicit market-vs-model difference for quoted winner outcomes only; a difference is not proof of value.
- Optional Elo/power ratings, ranks, recent form, head-to-head results, rest days, manual availability-risk adjustment, neutral-venue flag, and sport-specific stats.
- Local CSV import/export and separate historical-outcome evaluation.

### Sport-aware starter models

- **Football:** independent Poisson scoreline prior; uses rank/form/H2H and a small venue term, or user-entered expected-goals-for/against when all four values are available. Derives 1X2, double chance, goal totals and BTTS. The optional xG inputs are treated as estimates, not provider-verified data.
- **Basketball:** two-way winner logit using Elo (when supplied) or rank, last-five wins, H2H, a small home-court term, rest/availability adjustments, and points-scored/allowed inputs.
- **Tennis:** set-strength estimate using rating/rank, form, H2H, serve/return-point rates and surface win record. An optional best-of-three/five format converts set chance into match chance. No live surface/player data is fetched.
- **Snooker:** frame-strength estimate using rating/rank, recent form, H2H, frame-win share and break average. Best-of frame length converts frame chance to match chance.
- **Table tennis:** set-strength estimate using rating/rank, recent form, H2H, set-win and point-win rates; best-of-five/seven changes the match estimate.
- **Darts:** leg-strength estimate using rating/rank, form, H2H, three-dart average, checkout rate and 180s per leg; best-of legs converts leg chance to match chance.

For team/player rating inputs, the Elo logit uses the standard 400-point scale. Where no Elo ratings are provided, a bounded log-rank ratio is used instead. The form and H2H adjustments are deliberately small. Rest and availability inputs are user judgments—not injury or travel feeds. The odds blend weights (60% market with two sources, 50% with one, prior-only with none), sport coefficients and Poisson assumptions are prototype choices, **not trained or calibrated**. More inputs only mean greater input coverage; they do not mean greater accuracy.

### Model QA / backtesting

Import historical rows with an `actualOutcome` value (`home`, `draw`, `away`, or `1`, `X`, `2`). Silent SCORE reports per-sport winner accuracy, Brier score, log loss, calibration bins, and a normalized-market baseline where odds are included. Two-way and three-way Brier values must be read separately. The tool cannot verify that features were available before the event or that a held-out time split is independent. Use pre-event snapshots, lock a test period, and do not tune on it.

## Source status and limits

**The reduced-scope live feed is optional and not configured until a private key is supplied.** Demo rows and sample prices remain synthetic, and are always marked as such. The original Nigerian bookmaker sources remain unconnected: their published terms do not grant permission for the external automated odds display this project would need:

- **SportyBet:** its [Nigeria website-use terms](https://www.sportybet.com/ng/m/help/about/terms-and-conditions/use-of-the-website) say fixture, odds and other site information is for personal use; distribution or commercial exploitation is prohibited. The same terms restrict robots and interference with the website. I found no official public API documentation or separate feed licence for this use. The app will not scrape it or reverse-engineer its client endpoints.
- **football.com:** the requested site is the [Football.com Nigeria sportsbook](https://www.football.com/ng/). Its [sports menu](https://www.football.com/ng/sports?source=home) currently lists all six requested sports. Its [Nigeria website-use terms](https://www.football.com/ng/help/about/terms-and-conditions/use_of_the_website) likewise limit odds/fixture information to personal use, prohibit distribution or commercial exploitation, and restrict robots/interference. No public API documentation or separate data licence for this dashboard was found.
- **Optional private import:** local entry/CSV is retained as a fallback for data the user already has permission to use. It is not automatic and does **not** satisfy the main requirement.
- **Approved $0 pilot, with reduced scope:** [The Odds API](https://the-odds-api.com/) advertised a free Starter plan with 500 credits/month and requires a registered API key. Its [published sports catalog](https://the-odds-api.com/sports-odds-data/sports-apis.html) lists soccer/football, basketball and tennis, but does not list darts, snooker or table tennis; its [bookmaker directory](https://the-odds-api.com/sports-odds-data/bookmaker-apis.html) does not list SportyBet or football.com. Its [terms](https://the-odds-api.com/terms-and-conditions.html) permit dashboard use and derived analysis subject to terms; raw-data redistribution is prohibited. This repository now includes a Node server-side key proxy, selected-region/sport/competition controls, h2h-only odds fetching, a 20-competition per-sync cap, concurrency deduplication, a 15-minute odds cache, quota/error reporting and provider-event normalization. No key is included. The actual current account limits and provider coverage remain authoritative; there is no Nigeria-specific region, and the pilot does not meet the six-sport/source brief.
- **Broader but paid alternative:** [Odds-API.io's sports catalog](https://odds-api.io/sports) lists all six sports, and its [SportyBet page](https://odds-api.io/sportsbooks/sportybet) lists SportyBet for ten sports—but not darts, snooker or table tennis. Its [terms](https://odds-api.io/terms) state new free-tier accounts are no longer available; its [pricing](https://odds-api.io/pricing) starts at £49/month. I found no verified football.com feed there. It therefore does not meet the $0, exact-source and full-coverage requirements.
- **Results and competition coverage:** no permitted free source has been verified for a complete, continuously refreshed schedule/results feed across all requested competitions. The demo fixtures are fictional, and the app contains no live or historical dataset.

The approved API pilot now supplies an alternate-provider route for selected soccer, basketball and tennis competitions once a key is configured. The original request is still **not satisfied**: it requires all six sports and SportyBet plus football.com. That complete scope needs an operator-issued API/data licence or a further approved change to source/sport coverage. A third-party repository or an endpoint visible in a website's client is not proof of authorization. This is a source/terms finding, not legal advice; confirm current terms and get written permission for any external feed use.

## No-spend project checkpoints

These percentages are rough engineering-feasibility estimates for Silent SCORE—not match probabilities, measured odds or a promise of outcomes.

| Feasibility | Checkpoint | Status |
|---:|---|---|
| **100%** | Six-sport local dashboard, transparent starter models and browser storage | Available now; no paid dependencies |
| **95%** | Optional local/manual comparison and multi-sport CSV workflow | Implemented as a fallback only; it does not meet the requested automatic population |
| **85%** | Pilot an approved $0 alternative feed for soccer, basketball and tennis | Server proxy and UI implemented; needs a private registered key, available plan credits and a coverage check; it omits three sports and both requested bookmakers |
| **75%** | Validate models on pre-match, held-out results | QA calculations implemented; no real historical data or verdict yet |
| **35%** | Automatic schedules/results across all six sports and competitions | No complete, verified $0 source found; coverage, licence and quotas remain unknown |
| **10%** | Automatic SportyBet odds for this dashboard | Blocked absent an operator-approved API/feed licence; current public terms do not authorize scraping or redistribution |
| **5%** | Automatic football.com odds for this dashboard | Same permission blocker; exact site is known, but no permitted API/feed was found |
| **1%** | Guarantee 100% wins or durable profit | Not responsibly promiseable; no model can make this a deliverable |

The approved alternate-provider pilot still depends on the user's private key and provider account/credits. The original source-dependent checkpoints remain open. “Proceed” does not justify fabricating current odds, scraping an undocumented endpoint, bypassing controls or treating manual input as completion of the original automatic-data requirement.

## Public repository research reviewed

Documentation was reviewed for methods and engineering patterns only; no project code was copied and no repository endorses Silent SCORE.

- [SportsBetting](https://github.com/earg555890/SportsBetting): separate mock/live data paths and odds comparison.
- [world-cup-predictor](https://github.com/qnicondavid/world-cup-predictor): held-out scoring, market benchmarking and careful uncertainty reporting.
- [uefa-cups-predictor](https://github.com/visvaya/uefa-cups-predictor): a manual CSV fallback when automated data collection is not appropriate.
- [the-model-legacy](https://github.com/arsantiagolopez/the-model-legacy): tennis-model feature ideas including Elo, surface history, form and serve/return context.
- [snooker-elo](https://github.com/Nathan-S2306/snooker-elo): frame-level rating and match-format conversion; this informed the best-of-frames calculation approach.
- [sportyBet-odds-scraper](https://github.com/Edehisaboi/sportyBet-odds-scraper): reviewed as a community scraper example only. It is not used here; a third-party scraper is not proof of official permission, stability, or suitability for this app.

## Structure

```text
index.html             Six-sport dashboard, live-feed controls and dialogs
styles.css              Responsive local-first UI; no external font dependency
server.js               Private The Odds API key proxy, static server, quota/cache handling
src/app.js              Provider sync UI, model views, browser storage, CSV import/export
src/live.js              Provider catalog/event normalization and credit estimates
src/data.js              Six-sport synthetic data and CSV schema
src/model.js             Odds normalization and sport-aware estimates
src/backtest.js          Brier, log loss, accuracy, market baseline, calibration
tests/*.test.js          Node built-in model, provider-normalization and server tests
```
