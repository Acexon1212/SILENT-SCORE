import { CSV_COLUMNS, DEMO_FIXTURES, SPORTS, SPORT_BY_ID } from "./data.js";
import { evaluateForecasts } from "./backtest.js";
import { normalizeTheOddsCatalog, normalizeTheOddsEvents } from "./live.js";
import {
  analyzeFixture,
  formatOdds,
  formatPercent,
  getRankedSelections,
  getSelections,
  makeId,
  parseOptionalNumber,
  sourceLabel,
} from "./model.js";

const STORAGE_KEY = "silent-core-custom-fixtures-v2";
const BACKTEST_KEY = "silent-core-backtest-rows-v1";
const LIVE_PREFERENCES_KEY = "silent-core-live-preferences-v1";
const STATIC_DEMO_ONLY = document.documentElement.dataset.demoOnly === "true";
const PAGE_LABELS = { overview: "Overview", analysis: "Match analysis", validation: "Model QA", roadmap: "Build roadmap", sources: "Data sources" };
const LIVE_SPORTS = ["football", "basketball", "tennis"];
const DEFAULT_LIVE_PREFERENCES = { region: "eu", groups: [...LIVE_SPORTS], competitionKeys: [] };
const COMMON_STATS = [
  { key: "ratingHome", label: "Side 1 Elo / power rating", min: 500, max: 3000, step: 1 },
  { key: "ratingAway", label: "Side 2 Elo / power rating", min: 500, max: 3000, step: 1 },
  { key: "restHome", label: "Side 1 rest days", min: 0, max: 30, step: 1 },
  { key: "restAway", label: "Side 2 rest days", min: 0, max: 30, step: 1 },
  { key: "availabilityHome", label: "Side 1 availability risk", min: 0, max: 5, step: 0.5 },
  { key: "availabilityAway", label: "Side 2 availability risk", min: 0, max: 5, step: 0.5 },
];
const INPUT_STATS = {
  football: [
    { key: "homeXgFor", label: "Side 1 expected goals for", min: 0, max: 6, step: 0.01, placeholder: "e.g. 1.55" },
    { key: "homeXgAgainst", label: "Side 1 expected goals against", min: 0, max: 6, step: 0.01, placeholder: "e.g. 1.10" },
    { key: "awayXgFor", label: "Side 2 expected goals for", min: 0, max: 6, step: 0.01, placeholder: "e.g. 1.30" },
    { key: "awayXgAgainst", label: "Side 2 expected goals against", min: 0, max: 6, step: 0.01, placeholder: "e.g. 1.40" },
  ],
  basketball: [
    { key: "homeOffRating", label: "Side 1 points scored / game", min: 50, max: 200, step: 0.1, placeholder: "e.g. 116" },
    { key: "homeDefRating", label: "Side 1 points allowed / game", min: 50, max: 200, step: 0.1, placeholder: "e.g. 108" },
    { key: "awayOffRating", label: "Side 2 points scored / game", min: 50, max: 200, step: 0.1, placeholder: "e.g. 112" },
    { key: "awayDefRating", label: "Side 2 points allowed / game", min: 50, max: 200, step: 0.1, placeholder: "e.g. 111" },
  ],
  tennis: [
    { key: "surface", label: "Court surface", type: "select", options: ["Hard", "Clay", "Grass", "Indoor", "Unknown"] },
    { key: "bestOf", label: "Best of sets", type: "select", options: ["3", "5"] },
    { key: "homeServePct", label: "Side 1 service points won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 67" },
    { key: "awayServePct", label: "Side 2 service points won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 64" },
    { key: "homeReturnPct", label: "Side 1 return points won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 39" },
    { key: "awayReturnPct", label: "Side 2 return points won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 37" },
    { key: "homeSurfaceWinPct", label: "Side 1 surface win %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 70" },
    { key: "awaySurfaceWinPct", label: "Side 2 surface win %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 58" },
  ],
  snooker: [
    { key: "bestOfFrames", label: "Best of frames", min: 1, max: 99, step: 2, placeholder: "e.g. 11" },
    { key: "homeFrameWinPct", label: "Side 1 frames won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 58" },
    { key: "awayFrameWinPct", label: "Side 2 frames won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 54" },
    { key: "homeBreakAverage", label: "Side 1 scoring / break average", min: 0, max: 150, step: 0.1, placeholder: "e.g. 72" },
    { key: "awayBreakAverage", label: "Side 2 scoring / break average", min: 0, max: 150, step: 0.1, placeholder: "e.g. 66" },
  ],
  "table-tennis": [
    { key: "bestOfSets", label: "Best of sets", type: "select", options: ["5", "7"] },
    { key: "homeSetWinPct", label: "Side 1 sets won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 68" },
    { key: "awaySetWinPct", label: "Side 2 sets won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 60" },
    { key: "homePointWinPct", label: "Side 1 points won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 55" },
    { key: "awayPointWinPct", label: "Side 2 points won %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 48" },
  ],
  darts: [
    { key: "bestOfLegs", label: "Best of legs", min: 1, max: 101, step: 2, placeholder: "e.g. 11" },
    { key: "homeThreeDartAverage", label: "Side 1 three-dart average", min: 0, max: 150, step: 0.1, placeholder: "e.g. 96.5" },
    { key: "awayThreeDartAverage", label: "Side 2 three-dart average", min: 0, max: 150, step: 0.1, placeholder: "e.g. 92.8" },
    { key: "homeCheckoutPct", label: "Side 1 checkout %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 42" },
    { key: "awayCheckoutPct", label: "Side 2 checkout %", min: 0, max: 100, step: 0.1, placeholder: "e.g. 37" },
    { key: "home180PerLeg", label: "Side 1 180s per leg", min: 0, max: 3, step: 0.01, placeholder: "e.g. 0.31" },
    { key: "away180PerLeg", label: "Side 2 180s per leg", min: 0, max: 3, step: 0.01, placeholder: "e.g. 0.25" },
  ],
};
const STAT_CSV_KEYS = [...COMMON_STATS.map((field) => field.key), ...Object.values(INPUT_STATS).flat().map((field) => field.key)];
const STAT_LABELS = {
  ratingHome: "Side 1 Elo / power rating", ratingAway: "Side 2 Elo / power rating", restHome: "Side 1 rest days", restAway: "Side 2 rest days", availabilityHome: "Side 1 availability risk", availabilityAway: "Side 2 availability risk", neutralVenue: "Neutral venue",
  homeXgFor: "Side 1 xG for", homeXgAgainst: "Side 1 xG against", awayXgFor: "Side 2 xG for", awayXgAgainst: "Side 2 xG against",
  homeOffRating: "Side 1 points scored / game", awayOffRating: "Side 2 points scored / game", homeDefRating: "Side 1 points allowed / game", awayDefRating: "Side 2 points allowed / game",
  surface: "Court surface", bestOf: "Best of sets", homeServePct: "Side 1 service points won %", awayServePct: "Side 2 service points won %", homeReturnPct: "Side 1 return points won %", awayReturnPct: "Side 2 return points won %", homeSurfaceWinPct: "Side 1 surface win %", awaySurfaceWinPct: "Side 2 surface win %",
  bestOfFrames: "Best of frames", homeFrameWinPct: "Side 1 frames won %", awayFrameWinPct: "Side 2 frames won %", homeBreakAverage: "Side 1 break average", awayBreakAverage: "Side 2 break average",
  bestOfSets: "Best of sets", homeSetWinPct: "Side 1 sets won %", awaySetWinPct: "Side 2 sets won %", homePointWinPct: "Side 1 points won %", awayPointWinPct: "Side 2 points won %",
  bestOfLegs: "Best of legs", homeThreeDartAverage: "Side 1 three-dart average", awayThreeDartAverage: "Side 2 three-dart average", homeCheckoutPct: "Side 1 checkout %", awayCheckoutPct: "Side 2 checkout %", home180PerLeg: "Side 1 180s per leg", away180PerLeg: "Side 2 180s per leg",
};

let customFixtures = Array.isArray(loadJson(STORAGE_KEY, [])) ? loadJson(STORAGE_KEY, []) : [];
let backtestRows = Array.isArray(loadJson(BACKTEST_KEY, [])) ? loadJson(BACKTEST_KEY, []) : [];
const storedLivePreferences = loadJson(LIVE_PREFERENCES_KEY, null);
const savedLivePreferences = storedLivePreferences ?? DEFAULT_LIVE_PREFERENCES;
const hasSavedLivePreferences = storedLivePreferences !== null;
let livePreferences = {
  region: ["eu", "uk", "us", "us2", "au", "us_dfs", "us_ex", "au_ex"].includes(savedLivePreferences?.region) ? savedLivePreferences.region : "eu",
  groups: Array.isArray(savedLivePreferences?.groups) ? savedLivePreferences.groups.filter((group) => LIVE_SPORTS.includes(group)) : [...LIVE_SPORTS],
  competitionKeys: Array.isArray(savedLivePreferences?.competitionKeys) ? savedLivePreferences.competitionKeys.filter((key) => typeof key === "string" && key.length <= 120) : [],
};
let liveStatus = null;
let liveCatalog = [];
let liveFixtures = [];
let liveCatalogMeta = null;
let liveProviderState = "checking";
let liveFeedBusy = false;
let liveCatalogBusy = false;
let liveSyncAt = null;
let liveLastError = "";
let livePartialSync = false;
let fixtures = [...DEMO_FIXTURES, ...customFixtures];
let activePage = "overview";
let activeFilter = "all";
let sportFilter = "all";
let analysisSportFilter = "all";
let activeFixtureId = fixtures[0]?.id ?? null;
let toastTimer;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function loadJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function saveFixtures() { return persist(STORAGE_KEY, customFixtures); }
function saveBacktest() { return persist(BACKTEST_KEY, backtestRows); }

function rebuildFixtureList() {
  fixtures = [...liveFixtures, ...customFixtures, ...DEMO_FIXTURES];
  if (!fixtures.some((fixture) => fixture.id === activeFixtureId)) activeFixtureId = fixtures[0]?.id ?? null;
}

function saveLivePreferences() {
  persist(LIVE_PREFERENCES_KEY, livePreferences);
}

function formatTimestamp(value) {
  if (!value) return "Not synced";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not synced";
}

function updateLiveSummary() {
  if (STATIC_DEMO_ONLY) {
    const sampleCount = DEMO_FIXTURES.length;
    const mode = $("#app-mode-label");
    const connection = $("#connection-label");
    const summary = $("#source-summary-text");
    const sourceSummary = $("#fixture-sources-summary");
    const quickReadTag = $("#quick-read-tag");
    const notice = $("#fixture-data-notice");
    const stamp = $("#source-status-stamp");
    if (mode) mode.textContent = "PUBLIC DEMO · SAMPLE DATA ONLY";
    if (connection) connection.textContent = "Demo data only · live odds disabled";
    if (summary) summary.textContent = "Public demo · no live provider";
    if (sourceSummary) sourceSummary.textContent = `${sampleCount} synthetic samples · ${customFixtures.length} local entries`;
    if (quickReadTag) quickReadTag.textContent = "SAMPLE";
    if (notice) notice.innerHTML = "<strong>Public demo only.</strong> Fixtures and prices are illustrative samples. Live schedules, bookmaker odds and API sync are disabled on this website.";
    if (stamp) stamp.innerHTML = "<i></i> PUBLIC DEMO · SYNTHETIC DATA";
    return;
  }
  const liveCount = liveFixtures.length;
  const sampleCount = DEMO_FIXTURES.length;
  const mode = $("#app-mode-label");
  const connection = $("#connection-label");
  const summary = $("#source-summary-text");
  const sourceSummary = $("#fixture-sources-summary");
  const quickReadTag = $("#quick-read-tag");
  const noEventsAfterSync = !liveCount && Boolean(liveSyncAt) && !liveLastError && !livePartialSync;
  if (quickReadTag) quickReadTag.textContent = liveCount ? "LIVE + SAMPLE" : "SAMPLE";
  if (mode) mode.textContent = liveCount ? liveLastError ? "LIVE FEED · LAST SYNC STALE" : livePartialSync ? "LIVE FEED · PARTIAL SYNC" : "LIVE FEED · SAMPLES LABELLED" : noEventsAfterSync ? "LIVE FEED · NO EVENTS" : livePartialSync ? "LIVE FEED · PARTIAL SYNC" : liveProviderState === "ready" ? "LIVE FEED READY · NOT SYNCED" : liveProviderState === "provider-error" ? "DEMO · LIVE FEED ERROR" : "DEMO · LIVE FEED NOT SYNCED";
  if (connection) connection.textContent = liveCount ? `${liveCount} provider events · ${livePreferences.region.toUpperCase()}${liveLastError ? " · refresh failed" : livePartialSync ? " · some competitions failed" : ""}` : noEventsAfterSync ? "Last sync found no upcoming provider events" : livePartialSync ? "Partial provider sync · inspect competition errors" : liveProviderState === "ready" ? "Provider ready · choose competitions to sync" : liveProviderState === "key-missing" ? "API key required · demo data shown" : liveProviderState === "server-error" ? "Live server unavailable · demo data shown" : liveProviderState === "provider-error" ? "Provider request failed · demo data shown" : "Demo data · no live sync yet";
  if (summary) summary.textContent = liveCount ? `${liveCount} live events · other data remains sample` : noEventsAfterSync ? "Synced · no upcoming events" : livePartialSync ? "Partial sync · check competition errors" : liveProviderState === "ready" ? "Key configured · select competitions" : liveProviderState === "key-missing" ? "The Odds API · key required" : liveProviderState === "server-error" ? "Start the Node server for live data" : liveProviderState === "provider-error" ? "Provider error · see sync details" : "The Odds API · checking setup";
  if (sourceSummary) sourceSummary.textContent = liveCount ? `${liveCount} live · ${sampleCount} synthetic samples · ${customFixtures.length} local` : `${sampleCount} synthetic samples · ${customFixtures.length} local entries`;
  const notice = $("#fixture-data-notice");
  if (notice) {
    notice.innerHTML = liveCount
      ? `<strong>Separate data streams.</strong> ${liveCount} event(s) were fetched from The Odds API in ${esc(livePreferences.region.toUpperCase())} region, last synced ${esc(formatTimestamp(liveSyncAt))}. They appear beside clearly labelled synthetic samples; none of the live events come from SportyBet or football.com.`
      : `<strong>Illustrative data only.</strong> All six sports start with synthetic demo fixtures and sample prices—not live schedules or SportyBet/football.com markets. Use the optional provider sync below to fetch a limited, separate football/basketball/tennis feed.`;
  }
  const stamp = $("#source-status-stamp");
  if (stamp) {
    stamp.innerHTML = `<i></i> ${liveCount ? liveLastError ? "ODDS API · STALE DATA" : livePartialSync ? "ODDS API · PARTIAL SYNC" : "ODDS API · SYNCED" : liveSyncAt && !liveLastError && !livePartialSync ? "ODDS API · NO EVENTS" : livePartialSync ? "ODDS API · PARTIAL SYNC" : liveProviderState === "ready" ? "ODDS API · KEY READY" : liveProviderState === "key-missing" ? "ODDS API · KEY REQUIRED" : liveProviderState === "server-error" ? "LIVE SERVER OFFLINE" : liveProviderState === "provider-error" ? "ODDS API · REQUEST ERROR" : "CHECKING PROVIDER"}`;
  }
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function niceNumber(value, digits = 1) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—";
}

function percentagePoints(value) {
  if (!Number.isFinite(value)) return "—";
  const points = value * 100;
  return `${points > 0 ? "+" : ""}${points.toFixed(1)} pp`;
}

function displayMetric(value, digits = 1) {
  if (value === null || value === undefined || value === "") return "—";
  return typeof value === "number" ? value.toFixed(digits) : esc(value);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3600);
}

function switchPage(page) {
  if (!PAGE_LABELS[page]) return;
  activePage = page;
  $$(".view").forEach((view) => {
    const active = view.id === `view-${page}`;
    view.classList.toggle("active", active);
    view.hidden = !active;
  });
  $$("[data-page]").forEach((button) => {
    const active = button.dataset.page === page;
    button.classList.toggle("active", active);
    if (button.classList.contains("nav-item")) {
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  });
  $("#current-section").textContent = PAGE_LABELS[page];
  if (page === "analysis") renderAnalysis();
  if (page === "overview") renderOverview();
  if (page === "validation") renderValidation();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderSummary() {
  $("#stat-fixtures").textContent = String(fixtures.length).padStart(2, "0");
  $("#nav-analysis-count").textContent = String(fixtures.length).padStart(2, "0");
  $("#analysis-fixture-count").textContent = `${fixtures.filter((fixture) => analysisSportFilter === "all" || fixture.sport === analysisSportFilter).length} EVENTS`;
  updateLiveSummary();
}

function renderSportFilters() {
  const container = $("#sport-filter-bar");
  if (!container) return;
  const counts = Object.fromEntries(SPORTS.map((sport) => [sport.id, fixtures.filter((fixture) => fixture.sport === sport.id).length]));
  container.innerHTML = `<button class="sport-filter-chip ${sportFilter === "all" ? "active" : ""}" data-sport-filter="all">All sports <small>${fixtures.length}</small></button>${SPORTS.map((sport) => `<button class="sport-filter-chip ${sportFilter === sport.id ? "active" : ""}" data-sport-filter="${sport.id}"><i>${sport.short}</i>${sport.label}<small>${counts[sport.id]}</small></button>`).join("")}`;
}

function renderOverview() {
  rebuildFixtureList();
  renderSummary();
  renderSportFilters();
  $$("[data-filter]").forEach((button) => button.classList.toggle("active", button.dataset.filter === activeFilter));
  const liveFilter = $("[data-filter='live']");
  if (liveFilter) liveFilter.textContent = `Live feed only${liveFixtures.length ? ` · ${liveFixtures.length}` : ""}`;
  const all = getRankedSelections(fixtures, sportFilter);
  const filtered = all.filter((pick) => {
    if (activeFilter === "live") return pick.fixture.isLiveData === true;
    if (activeFilter === "high") return pick.probability >= 0.75;
    if (activeFilter === "value") return pick.edge !== null && pick.edge > 0.005;
    return true;
  });
  const visible = filtered.slice(0, 9);
  $("#signal-count").textContent = `${filtered.length} OPTIONS`;
  $("#signal-list").innerHTML = visible.length
    ? visible.map(renderSignal).join("")
    : `<div class="empty-signals"><div><strong>${activeFilter === "value" ? "No positive model edge to display" : activeFilter === "live" ? "No provider events in this filter" : "No options match this filter"}</strong><p>${activeFilter === "value" ? "A price/model gap is shown only for complete quoted markets; it is not proof of value." : activeFilter === "live" ? "Choose a competition and sync The Odds API feed above. Synthetic samples are never presented as live." : "Try another sport filter or add events in Match Analysis."}</p></div></div>`;
  const first = all[0];
  if (first) {
    $("#quick-probability").textContent = formatPercent(first.probability);
    $("#quick-quality").textContent = first.fixture.isDemo ? "Synthetic" : analyzeFixture(first.fixture).coverage.label.replace(" input coverage", "");
    $("#top-read-copy").textContent = `${first.label} in ${SPORT_BY_ID[first.fixture.sport]?.label ?? "this event"} is the highest model estimate in the selected set. That is not a claim it is safe, profitable or certain.`;
  } else {
    $("#quick-probability").textContent = "—";
    $("#quick-quality").textContent = "—";
  }
}

function renderSignal(pick) {
  const fixture = pick.fixture;
  const sport = SPORT_BY_ID[fixture.sport];
  const quote = pick.bestPrice;
  const quoteKind = fixture.isLiveData ? "provider" : fixture.isDemo ? "sample" : "entered";
  const priceHtml = quote
    ? `<strong>${formatOdds(quote.odds)}</strong><small>best ${quoteKind} · ${esc(sourceLabel(quote.source, quote.sourceName, fixture.isDemo))}</small>`
    : `<strong class="unavailable">${formatOdds(pick.fairOdds)}</strong><small>model fair · no quote</small>`;
  let edgeHtml = `<strong class="neutral">—</strong><small>not quoted</small>`;
  if (pick.edge !== null) {
    const positive = pick.edge > 0.0005;
    edgeHtml = `<strong class="${positive ? "positive" : "neutral"}"><span class="edge-mark">${positive ? "↗" : "·"}</span>${esc(percentagePoints(pick.edge))}</strong><small>vs devigged market</small>`;
  }
  return `<article class="signal-row" title="Prototype probability estimate; not a guaranteed outcome">
    <div class="market-code">${esc(pick.code)}</div>
    <div class="signal-match"><div class="signal-teams">${esc(fixture.home)}<span>vs</span>${esc(fixture.away)}</div><div class="signal-description"><span class="sport-mini-tag">${esc(sport?.short ?? "SP")}</span><span>${esc(pick.label)}</span><span>·</span><span class="match-league">${esc(fixture.league || "Competition not entered")}</span></div></div>
    <div class="signal-probability"><strong>${formatPercent(pick.probability)}</strong><small>model chance</small></div>
    <div class="signal-price">${priceHtml}</div>
    <div class="signal-edge">${edgeHtml}</div>
  </article>`;
}

function currentFixture() {
  return fixtures.find((fixture) => fixture.id === activeFixtureId) ?? fixtures.find((fixture) => analysisSportFilter === "all" || fixture.sport === analysisSportFilter) ?? fixtures[0] ?? null;
}

function renderAnalysisSportFilter() {
  const select = $("#analysis-sport-filter");
  select.innerHTML = `<option value="all">All sports</option>${SPORTS.map((sport) => `<option value="${sport.id}">${sport.label}</option>`).join("")}`;
  select.value = analysisSportFilter;
}

function renderFixturePicker() {
  const container = $("#fixture-picker");
  const listedFixtures = fixtures.filter((fixture) => analysisSportFilter === "all" || fixture.sport === analysisSportFilter);
  if (!listedFixtures.some((fixture) => fixture.id === activeFixtureId)) activeFixtureId = listedFixtures[0]?.id ?? null;
  if (!listedFixtures.length) {
    container.innerHTML = `<div class="empty-signals"><div><strong>No events in this filter</strong><p>Add an event or import a multi-sport CSV.</p></div></div>`;
    return;
  }
  container.innerHTML = listedFixtures.map((fixture, index) => `
    <button class="fixture-option ${fixture.id === activeFixtureId ? "active" : ""}" data-fixture-id="${esc(fixture.id)}" aria-pressed="${fixture.id === activeFixtureId}">
      <span class="fixture-league"><i class="fixture-sport-dot">${esc(SPORT_BY_ID[fixture.sport]?.short ?? "SP")}</i>${esc(fixture.league || "No competition")} · ${esc(fixture.kickoff || `Event ${String(index + 1).padStart(2, "0")}`)}</span>
      <span class="fixture-pair">${esc(fixture.home)} <span style="color:#6b776d">vs</span> ${esc(fixture.away)}${fixture.isLiveData ? " <i class=\"live-fixture-label\">LIVE FEED</i>" : fixture.isDemo ? " <i class=\"sample-fixture-label\">SYNTHETIC SAMPLE</i>" : " <i class=\"custom-label\">YOUR DATA</i>"}</span>
      <span class="fixture-rank">Rank <strong>${fixture.homeRank ?? "—"}</strong> vs <strong>${fixture.awayRank ?? "—"}</strong> · form ${fixture.homeForm ?? "—"}/${fixture.awayForm ?? "—"}</span>
    </button>`).join("");
}

function renderOutcomeBox(code, label, probability, marketProbability, isBest) {
  const marketText = marketProbability === null || marketProbability === undefined
    ? "no bookmaker quote"
    : `de-vigged market ${formatPercent(marketProbability)}`;
  return `<div class="outcome-box ${isBest ? "best" : ""}"><div class="outcome-top"><span>${esc(label)}</span><span class="outcome-code">${esc(code)}</span></div><strong class="outcome-value">${formatPercent(probability)}</strong><div class="outcome-bar"><i style="width:${Math.min(99, Math.max(1, probability * 100))}%"></i></div><div class="outcome-market">${marketText}</div></div>`;
}

function renderMarketTable(fixture, result) {
  const selections = getSelections(fixture, result).sort((a, b) => b.probability - a.probability);
  return `<div class="panel table-panel">
    <div class="section-panel-heading"><div><div class="eyebrow">RANKED MARKET OPTIONS</div><h3>Estimated chance vs available prices</h3></div><span>${esc(SPORT_BY_ID[fixture.sport]?.code ?? "WINNER")}</span></div>
    <div class="market-table-wrap"><table class="market-table"><thead><tr><th>Option</th><th>Market</th><th>Model</th><th>Fair odds</th><th>${fixture.isLiveData ? "Best provider" : fixture.isDemo ? "Best sample" : "Best entered"}</th><th>Model edge</th></tr></thead><tbody>
      ${selections.map((pick) => {
        const edgeClass = pick.edge === null ? "muted-cell" : pick.edge > 0.0005 ? "edge-positive" : "edge-negative";
        const price = pick.bestPrice ? `${formatOdds(pick.bestPrice.odds)} · ${esc(sourceLabel(pick.bestPrice.source, pick.bestPrice.sourceName, fixture.isDemo))}` : "No quote";
        const edge = pick.edge === null ? "—" : percentagePoints(pick.edge);
        return `<tr><td>${esc(pick.label)}</td><td>${esc(pick.type)}</td><td class="prob-cell">${formatPercent(pick.probability)}</td><td class="price-cell">${formatOdds(pick.fairOdds)}</td><td class="${pick.bestPrice ? "price-cell" : "muted-cell"}">${price}</td><td class="${edgeClass}">${edge}</td></tr>`;
      }).join("")}
    </tbody></table></div>
  </div>`;
}

function renderSourceComparison(result, fixture) {
  if (!result.sourceDetails.length) {
    return `<div class="panel source-compare"><div class="section-panel-heading"><div><div class="eyebrow">PRICE COMPARISON</div><h3>No bookmaker quotes available</h3></div><span>${fixture.isLiveData ? "NO H2H QUOTE" : "OFFLINE"}</span></div><div class="source-empty"><strong>Market-implied probabilities are unavailable.</strong> No complete winner-price set was returned or entered for this event. A model fair price is not a bookmaker quote.</div></div>`;
  }
  const outcomeNames = result.sport === "football" ? { home: "HOME", draw: "DRAW", away: "AWAY" } : { home: "SIDE 1", away: "SIDE 2" };
  const cards = result.sourceDetails.map((source) => `
    <div class="source-compare-card"><div class="source-compare-head"><span>${esc(sourceLabel(source.key, source.name, fixture.isDemo))}</span><small>overround ${((source.overround - 1) * 100).toFixed(1)}%</small></div>
      <div class="source-prob-line">${result.outcomes.map((key) => `<span>${outcomeNames[key]}<b>${formatPercent(source.probabilities[key])} · ${formatOdds(source.odds[key])}</b></span>`).join("")}</div>
    </div>`).join("");
  const sourceType = fixture.isLiveData ? "THE ODDS API" : fixture.isDemo ? "SYNTHETIC DEMO" : "LOCAL INPUT";
  return `<div class="panel source-compare"><div class="section-panel-heading"><div><div class="eyebrow">PRICE COMPARISON</div><h3>Bookmaker prices, margin-adjusted</h3></div><span>${result.sourceDetails.length} SOURCE${result.sourceDetails.length > 1 ? "S" : ""} · ${sourceType}</span></div><div class="source-compare-list">${cards}</div></div>`;
}

function describeModel(sport, sourceCount, marketWeight) {
  const blend = sourceCount ? `${Math.round(marketWeight * 100)}% de-vigged market + ${Math.round((1 - marketWeight) * 100)}% sport prior` : "sport prior only · no market odds";
  const descriptions = {
    football: "Independent Poisson goals from rank/form/H2H or entered xG-for/xG-against; derives 1X2, double chance, goal totals and BTTS.",
    basketball: "Elo-style winner logit from rank, last-five wins, H2H, home-court signal and optional points-for/against rates.",
    tennis: "Surface-aware set strength from ranking, form, H2H, serve/return rates and surface record; best-of format converts it to a match chance.",
    snooker: "Frame-level strength from rank, recent form, H2H, frame-win rate and break average; best-of frames are converted to match probability.",
    "table-tennis": "Set strength from rank, form, H2H, set-win rate and point-win rate; best-of-sets format affects the match chance.",
    darts: "Leg strength from rank, form, H2H, three-dart average, checkout rate and 180s per leg; leg format converts to a match chance.",
  };
  return `<strong>Prototype recipe:</strong> ${blend}. ${descriptions[sport]} These weights are not trained, calibrated, or validated.`;
}

function contextMetrics(fixture, result) {
  const sport = fixture.sport;
  const h2h = fixture.h2h ?? {};
  const h2hText = (Number(h2h.home) || 0) + (Number(h2h.draw) || 0) + (Number(h2h.away) || 0)
    ? `${h2h.home || 0} side 1 · ${h2h.draw || 0} draw · ${h2h.away || 0} side 2`
    : "No meetings entered";
  const stats = fixture.stats ?? {};
  const metricKeys = INPUT_STATS[sport] ?? [];
  const statRows = [...COMMON_STATS, ...metricKeys].map((field) => ({ label: STAT_LABELS[field.key] ?? field.label, value: stats[field.key] }));
  if (stats.neutralVenue) statRows.push({ label: "Venue adjustment", value: "Neutral venue" });
  if (sport === "football" && result.expectedGoals) statRows.push({ label: "Model expected goals", value: `${niceNumber(result.expectedGoals.home, 2)} — ${niceNumber(result.expectedGoals.away, 2)}` });
  const rankText = fixture.homeRank != null && fixture.awayRank != null ? `#${fixture.homeRank} vs #${fixture.awayRank}` : "Not entered · neutral prior";
  const maxForm = sport === "football" ? 15 : 5;
  const formText = fixture.homeForm != null && fixture.awayForm != null ? `${fixture.homeForm}/${maxForm} vs ${fixture.awayForm}/${maxForm}` : "Not entered · neutral prior";
  return `
    <div class="context-list">
      <div class="context-row"><span>Rankings <small>1 = strongest</small></span><strong>${esc(rankText)}</strong></div>
      <div class="context-row"><span>Recent form <small>${sport === "football" ? "points / last 5" : "wins / last 5"}</small></span><strong>${esc(formText)}</strong></div>
      <div class="context-row"><span>Head-to-head <small>small weight only</small></span><strong>${esc(h2hText)}</strong></div>
      ${statRows.filter((row) => row.value !== null && row.value !== undefined && row.value !== "").map((row) => `<div class="context-row"><span>${esc(row.label)}</span><strong>${typeof row.value === "number" ? niceNumber(row.value, 1) : esc(row.value)}</strong></div>`).join("")}
      <div class="context-row"><span>Market sets</span><strong>${result.sourceDetails.length} complete</strong></div>
      <div class="context-row"><span>Input coverage <small>not accuracy</small></span><strong class="${result.coverage.points >= 5 ? "context-medium" : "context-low"}">${result.coverage.points}/${result.coverage.outOf} groups</strong></div>
    </div>`;
}

function renderContext(fixture, result) {
  return `<div class="panel context-panel"><div class="section-panel-heading"><div><div class="eyebrow">SPORT CONTEXT</div><h3>Inputs used</h3></div><span class="${result.coverage.points >= 5 ? "context-medium" : "context-low"}">${esc(result.coverage.label.toUpperCase())}</span></div>
    ${contextMetrics(fixture, result)}
    <div class="context-note"><strong>Coverage is not accuracy.</strong> H2H can be stale or noisy; injuries, line-ups, travel, rest, weather, surface, format and changing player conditions are not automatically verified.</div>
  </div>`;
}

function renderAnalysis() {
  rebuildFixtureList();
  renderSummary();
  renderAnalysisSportFilter();
  renderFixturePicker();
  const fixture = currentFixture();
  const detail = $("#analysis-detail");
  if (!fixture) {
    detail.innerHTML = `<div class="panel empty-signals"><div><strong>Add your first event</strong><p>No fixtures are connected. Add one manually or import a multi-sport CSV.</p></div></div>`;
    return;
  }
  const result = analyzeFixture(fixture);
  const highestOutcome = Object.keys(result.probabilities).sort((a, b) => result.probabilities[b] - result.probabilities[a])[0];
  const sourceCount = result.sourceDetails.length;
  const sport = SPORT_BY_ID[fixture.sport];
  const outcomeLabels = fixture.sport === "football"
    ? [{ key: "home", code: "1", label: "HOME WIN" }, { key: "draw", code: "X", label: "DRAW" }, { key: "away", code: "2", label: "AWAY WIN" }]
    : [{ key: "home", code: "1", label: sport?.sideNames[0]?.toUpperCase() ?? "SIDE 1" }, { key: "away", code: "2", label: sport?.sideNames[1]?.toUpperCase() ?? "SIDE 2" }];
  detail.innerHTML = `
    <div class="panel detail-header"><div class="detail-teams"><div class="eyebrow"><span class="fixture-sport-badge">${esc(sport?.short ?? "SP")}</span>${esc(sport?.label ?? "Sport")} · ${esc(fixture.league || "COMPETITION NOT ENTERED")} · ${esc(fixture.kickoff || "TIME NOT ENTERED")}</div><h2>${esc(fixture.home)} <span style="color:#6e7b70">vs</span> ${esc(fixture.away)}</h2><p>${fixture.isLiveData ? `Provider data · ${esc(livePreferences.region.toUpperCase())} region · synced ${esc(formatTimestamp(fixture.liveSyncAt ?? liveSyncAt))}. Quotes can change.` : fixture.isDemo ? "Synthetic sample only—not a current event or real bookmaker price." : "Local input only. Estimated probabilities are point estimates, not certainty."}</p></div><div class="detail-actions">${fixture.isLiveData ? `<span class="live-fixture-pill">THE ODDS API · LIVE FEED</span>` : fixture.isDemo ? `<span class="sample-pill">SYNTHETIC DEMO</span>` : `<span class="custom-pill">YOUR LOCAL DATA</span>`}${!fixture.isDemo && !fixture.isLiveData ? `<button class="delete-button" data-action="delete-fixture" data-fixture-id="${esc(fixture.id)}">Delete event</button>` : ""}</div></div>
    <div class="panel probability-card"><div class="probability-card-header"><div><div class="eyebrow">${esc(sport?.code ?? "MATCH")} PROBABILITY ESTIMATE</div><h3>Possible event outcomes</h3></div><span class="model-chip">${sourceCount ? `${Math.round(result.marketWeight * 100)}% MARKET BLEND` : "NO ODDS · SPORT PRIOR"} · UNVALIDATED</span></div>
      <div class="outcome-grid ${outcomeLabels.length === 2 ? "two-outcomes" : ""}">${outcomeLabels.map((outcome) => renderOutcomeBox(outcome.code, outcome.label, result.probabilities[outcome.key], result.marketProbabilities?.[outcome.key] ?? null, highestOutcome === outcome.key)).join("")}</div>
      <div class="model-explain"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3.7 18a2 2 0 0 0 1.7 3h13.2a2 2 0 0 0 1.7-3L12 3Z"/><path d="M12 9v4m0 3h.01"/></svg><span>${describeModel(fixture.sport, sourceCount, result.marketWeight)}</span></div>
    </div>
    <div class="detail-columns">${renderMarketTable(fixture, result)}${renderContext(fixture, result)}</div>
    ${renderSourceComparison(result, fixture)}`;
}

function openDialog() {
  const dialog = $("#add-dialog");
  $("#form-error").hidden = true;
  const active = currentFixture();
  const sportSelect = $("#fixture-sport");
  sportSelect.value = active?.sport ?? "football";
  renderSportInputs(sportSelect.value);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  setTimeout(() => $("input[name=home]", dialog).focus(), 50);
}

function closeDialog() {
  const dialog = $("#add-dialog");
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

function renderSportInputs(sportId) {
  const sport = SPORT_BY_ID[sportId] ?? SPORT_BY_ID.football;
  const form = $("#analysis-form");
  $("#home-entry-label").innerHTML = `${sport.sideNames[0]} <b>*</b>`;
  $("#away-entry-label").innerHTML = `${sport.sideNames[1]} <b>*</b>`;
  $("#form-unit").textContent = sport.formLabel;
  $("#form-unit-away").textContent = sport.formLabel;
  $("input[name=homeForm]").max = sport.id === "football" ? "15" : "5";
  $("input[name=awayForm]").max = sport.id === "football" ? "15" : "5";
  $("#h2h-home-label").textContent = `H2H wins · ${sport.sideNames[0]}`;
  $("#h2h-away-label").textContent = `H2H wins · ${sport.sideNames[1]}`;
  $("#rating-home-label").textContent = `${sport.sideNames[0]} Elo / power rating`;
  $("#rating-away-label").textContent = `${sport.sideNames[1]} Elo / power rating`;
  $("#rest-home-label").textContent = `${sport.sideNames[0]} rest days`;
  $("#rest-away-label").textContent = `${sport.sideNames[1]} rest days`;
  $("#availability-home-label").innerHTML = `${sport.sideNames[0]} availability risk <small>0–5</small>`;
  $("#availability-away-label").innerHTML = `${sport.sideNames[1]} availability risk <small>0–5</small>`;
  $("#h2h-draw-field").hidden = !sport.hasDraw;
  $("input[name=h2hDraw]").disabled = !sport.hasDraw;
  $("#odds-help").textContent = "These optional prices are manual only. Live The Odds API fixtures are fetched separately by the provider sync; SportyBet and football.com are not connected.";
  renderAdvancedFields(sport);
  renderBookmakerFields(sport);
}

function renderAdvancedFields(sport) {
  const fields = INPUT_STATS[sport.id] ?? [];
  $("#sport-advanced-fields").innerHTML = fields.map((field) => {
    if (field.type === "select") {
      return `<label class="form-field"><span>${esc(field.label)}</span><select name="stat_${esc(field.key)}"><option value="" selected>Not supplied</option>${field.options.map((option) => `<option value="${esc(option)}">${esc(option)}</option>`).join("")}</select></label>`;
    }
    return `<label class="form-field"><span>${esc(field.label)}</span><input name="stat_${esc(field.key)}" type="number" min="${field.min}" max="${field.max}" step="${field.step}" placeholder="${esc(field.placeholder ?? "Optional")}"></label>`;
  }).join("");
}

function renderBookmakerFields(sport) {
  const outcomes = sport.hasDraw
    ? [{ key: "home", label: sport.sideNames[0], code: "1" }, { key: "draw", label: "Draw", code: "X" }, { key: "away", label: sport.sideNames[1], code: "2" }]
    : [{ key: "home", label: sport.sideNames[0], code: "1" }, { key: "away", label: sport.sideNames[1], code: "2" }];
  const countClass = outcomes.length === 3 ? "three-col" : "two-col";
  const sources = [
    { key: "sportybet", label: "SportyBet", css: "sporty", prefix: "sb" },
    { key: "football", label: "football.com", css: "football", prefix: "fc" },
  ];
  $("#bookmaker-fields").innerHTML = sources.map((source) => `<div class="bookmaker-input-block"><div class="bookmaker-name"><span class="book-dot ${source.css}"></span>${source.label}<small>manual only · not connected</small></div><div class="form-grid ${countClass} odds-grid">${outcomes.map((outcome) => `<label class="form-field"><span>${esc(outcome.label)} <small>${outcome.code}</small></span><input name="${source.prefix}${outcome.key === "home" ? "Home" : outcome.key === "draw" ? "Draw" : "Away"}" type="number" min="1.01" step="0.01" placeholder="e.g. 1.85"></label>`).join("")}</div></div>`).join("");
}

function readOptionalInteger(value, label, min, max, errors) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isInteger(number) || number < min || number > max) {
    errors.push(`${label} must be a whole number from ${min} to ${max}.`);
    return null;
  }
  return number;
}

function readOddsGroup(formData, prefix, sport, sourceName, errors) {
  const outcomeKeys = sport.hasDraw ? ["home", "draw", "away"] : ["home", "away"];
  const nameFor = (outcome) => `${prefix}${outcome === "home" ? "Home" : outcome === "draw" ? "Draw" : "Away"}`;
  const raw = outcomeKeys.map((key) => String(formData.get(nameFor(key)) ?? "").trim());
  const provided = raw.filter(Boolean).length;
  if (!provided) return null;
  if (provided !== outcomeKeys.length) {
    errors.push(`Enter every ${sport.hasDraw ? "1X2" : "two-way"} price for ${sourceName}, or leave that source blank.`);
    return null;
  }
  const values = raw.map(Number);
  if (values.some((value) => !Number.isFinite(value) || value <= 1)) {
    errors.push(`${sourceName} prices must be decimal odds greater than 1.00.`);
    return null;
  }
  return Object.fromEntries(outcomeKeys.map((key, index) => [key, values[index]]));
}

function collectStats(formData, sport, errors) {
  const stats = {};
  for (const field of COMMON_STATS) {
    const raw = String(formData.get(`stat_${field.key}`) ?? "").trim();
    if (!raw) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < field.min || value > field.max) errors.push(`${field.label} must be between ${field.min} and ${field.max}.`);
    else stats[field.key] = value;
  }
  if (formData.get("stat_neutralVenue")) stats.neutralVenue = true;
  for (const field of INPUT_STATS[sport.id] ?? []) {
    const raw = String(formData.get(`stat_${field.key}`) ?? "").trim();
    if (!raw) continue;
    if (field.type === "select") {
      stats[field.key] = raw;
      continue;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < field.min || value > field.max) {
      errors.push(`${field.label} must be between ${field.min} and ${field.max}.`);
    } else {
      stats[field.key] = value;
    }
  }
  return stats;
}

function submitFixture(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const errors = [];
  const sport = SPORT_BY_ID[String(data.get("sport"))] ?? SPORT_BY_ID.football;
  const home = String(data.get("home") ?? "").trim();
  const away = String(data.get("away") ?? "").trim();
  if (!home || !away) errors.push("Enter both competitors.");
  if (home && away && home.toLocaleLowerCase() === away.toLocaleLowerCase()) errors.push("Competitors must be different.");
  const homeRank = readOptionalInteger(data.get("homeRank"), "Rank 1", 1, 1000, errors);
  const awayRank = readOptionalInteger(data.get("awayRank"), "Rank 2", 1, 1000, errors);
  const maxForm = sport.id === "football" ? 15 : 5;
  const homeForm = readOptionalInteger(data.get("homeForm"), "Form 1", 0, maxForm, errors);
  const awayForm = readOptionalInteger(data.get("awayForm"), "Form 2", 0, maxForm, errors);
  const h2hHome = readOptionalInteger(data.get("h2hHome"), "H2H side 1 wins", 0, 100, errors);
  const h2hDraw = sport.hasDraw ? readOptionalInteger(data.get("h2hDraw"), "H2H draws", 0, 100, errors) : 0;
  const h2hAway = readOptionalInteger(data.get("h2hAway"), "H2H side 2 wins", 0, 100, errors);
  const stats = collectStats(data, sport, errors);
  const sportybet = readOddsGroup(data, "sb", sport, "SportyBet", errors);
  const football = readOddsGroup(data, "fc", sport, "football.com", errors);
  if (errors.length) {
    const error = $("#form-error");
    error.textContent = errors.join(" ");
    error.hidden = false;
    return;
  }
  const h2hProvided = [h2hHome, h2hDraw, h2hAway].some((value) => (value ?? 0) > 0);
  const fixture = {
    id: makeId(),
    sport: sport.id,
    home,
    away,
    league: String(data.get("league") ?? "").trim() || "Competition not entered",
    kickoff: String(data.get("kickoff") ?? "").trim(),
    homeRank,
    awayRank,
    homeForm,
    awayForm,
    h2h: h2hProvided ? { home: h2hHome ?? 0, draw: h2hDraw ?? 0, away: h2hAway ?? 0 } : { home: 0, draw: 0, away: 0 },
    stats,
    bookmakers: { sportybet, football },
    isDemo: false,
    isCustom: true,
  };
  customFixtures.unshift(fixture);
  const saved = saveFixtures();
  rebuildFixtureList();
  activeFixtureId = fixture.id;
  analysisSportFilter = "all";
  form.reset();
  renderSportInputs("football");
  closeDialog();
  switchPage("analysis");
  showToast(saved ? "Event analyzed and saved in this browser." : "Event analyzed for this session. Browser storage is unavailable.");
}

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') { current += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) {
      values.push(current.trim()); current = "";
    } else current += character;
  }
  values.push(current.trim());
  return values;
}

function csvNumber(row, key) {
  return parseOptionalNumber(row[String(key).toLowerCase()]);
}

function normalizedSportId(value) {
  const normalized = String(value ?? "").toLowerCase().trim().replace(/[_\s]+/g, "-");
  const alias = { tabletennis: "table-tennis", "table-tennis": "table-tennis", soccer: "football" };
  const id = alias[normalized] ?? normalized;
  const matched = SPORTS.find((sport) => sport.id === id || sport.label.toLowerCase() === String(value ?? "").toLowerCase().trim());
  return matched?.id ?? null;
}

function csvOdds(row, prefix, sport, label, rowNumber) {
  const keys = sport.hasDraw ? ["home", "draw", "away"] : ["home", "away"];
  const columns = keys.map((key) => `${prefix}${key}`);
  const values = columns.map((key) => String(row[key] ?? "").trim());
  const provided = values.filter(Boolean).length;
  if (!provided) return null;
  if (provided !== keys.length) throw new Error(`Row ${rowNumber}: enter all ${sport.hasDraw ? "three" : "two"} ${label} prices, or leave them blank.`);
  const numbers = values.map(Number);
  if (numbers.some((value) => !Number.isFinite(value) || value <= 1)) throw new Error(`Row ${rowNumber}: ${label} prices must be decimal odds above 1.00.`);
  return Object.fromEntries(keys.map((key, index) => [key, numbers[index]]));
}

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error("The CSV needs a header row and at least one event row.");
  const headers = parseCsvLine(lines[0]).map((header) => header.trim());
  const normalizedHeaders = headers.map((header) => header.toLowerCase());
  for (const required of ["sport", "home", "away"]) {
    if (!normalizedHeaders.includes(required)) throw new Error(`CSV must include a ${required} column. Download the multi-sport template.`);
  }
  const imported = [];
  for (let index = 1; index < lines.length; index += 1) {
    const cells = parseCsvLine(lines[index]);
    const row = Object.fromEntries(headers.map((header, cellIndex) => [header.toLowerCase(), cells[cellIndex] ?? ""]));
    const sportId = normalizedSportId(row.sport);
    const sport = SPORT_BY_ID[sportId];
    if (!sport) throw new Error(`Row ${index + 1}: sport must be football, basketball, tennis, snooker, table-tennis or darts.`);
    const home = String(row.home ?? "").trim();
    const away = String(row.away ?? "").trim();
    if (!home || !away) throw new Error(`Row ${index + 1}: both competitors are required.`);
    if (home.toLocaleLowerCase() === away.toLocaleLowerCase()) throw new Error(`Row ${index + 1}: competitors must be different.`);
    const maxForm = sport.id === "football" ? 15 : 5;
    const numbers = {};
    for (const [key, min, max] of [["homerank", 1, 1000], ["awayrank", 1, 1000], ["homeform", 0, maxForm], ["awayform", 0, maxForm], ["h2hhome", 0, 100], ["h2hdraw", 0, 100], ["h2haway", 0, 100]]) {
      const value = csvNumber(row, key);
      if (value !== null && (!Number.isInteger(value) || value < min || value > max)) throw new Error(`Row ${index + 1}: ${key} must be a whole number from ${min} to ${max}.`);
      numbers[key] = value;
    }
    if (sport.hasDraw === false && numbers.h2hdraw !== null && numbers.h2hdraw !== 0) throw new Error(`Row ${index + 1}: draw H2H must be blank or 0 for ${sport.label}.`);
    const stats = {};
    for (const field of [...COMMON_STATS, ...(INPUT_STATS[sport.id] ?? [])]) {
      const raw = String(row[field.key.toLowerCase()] ?? "").trim();
      if (!raw) continue;
      if (field.type === "select") {
        if (!field.options.includes(raw)) throw new Error(`Row ${index + 1}: ${field.key} must be one of ${field.options.join(", ")}.`);
        stats[field.key] = field.key === "surface" ? raw : Number(raw);
      } else {
        const value = Number(raw);
        if (!Number.isFinite(value) || value < field.min || value > field.max) throw new Error(`Row ${index + 1}: ${field.key} must be between ${field.min} and ${field.max}.`);
        stats[field.key] = value;
      }
    }
    if (String(row.neutralvenue).toLowerCase() === "true" || row.neutralvenue === "1") stats.neutralVenue = true;
    const sourcePrefix = (source) => source === "sportybet" ? "sb" : "fc";
    const fixture = {
      id: makeId(),
      sport: sport.id,
      home,
      away,
      league: String(row.league ?? "").trim() || "Competition not entered",
      kickoff: String(row.kickoff ?? "").trim(),
      homeRank: numbers.homerank,
      awayRank: numbers.awayrank,
      homeForm: numbers.homeform,
      awayForm: numbers.awayform,
      h2h: { home: numbers.h2hhome ?? 0, draw: numbers.h2hdraw ?? 0, away: numbers.h2haway ?? 0 },
      stats,
      bookmakers: {
        sportybet: csvOdds(row, sourcePrefix("sportybet"), sport, "SportyBet", index + 1),
        football: csvOdds(row, sourcePrefix("football"), sport, "football.com", index + 1),
      },
      actualOutcome: String(row.actualoutcome ?? "").trim(),
      isDemo: false,
      isCustom: true,
    };
    imported.push(fixture);
  }
  return imported;
}

async function importCsvFile(file) {
  try {
    const imported = parseCsv(await file.text());
    customFixtures = [...imported, ...customFixtures];
    const saved = saveFixtures();
    rebuildFixtureList();
    activeFixtureId = imported[0]?.id ?? activeFixtureId;
    analysisSportFilter = "all";
    switchPage("analysis");
    showToast(`${imported.length} multi-sport event${imported.length === 1 ? "" : "s"} imported${saved ? " and saved locally" : " for this session"}.`);
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Could not read that CSV file.");
  }
}

async function importBacktestFile(file) {
  try {
    const parsed = parseCsv(await file.text());
    const rows = parsed.filter((fixture) => fixture.actualOutcome);
    if (!rows.length) throw new Error("No actualOutcome values found. Add home/draw/away or 1/X/2 results, then import again.");
    backtestRows = [...rows, ...backtestRows];
    saveBacktest();
    renderValidation();
    showToast(`${rows.length} historical result${rows.length === 1 ? "" : "s"} scored. Check the data-split warning before interpreting results.`);
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Could not score that history CSV.");
  }
}

function quoteCsv(value) {
  const stringValue = String(value ?? "");
  return /[",\n]/.test(stringValue) ? `"${stringValue.replaceAll('"', '""')}"` : stringValue;
}

function downloadFile(filename, content, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportRow(fixture) {
  const flat = {
    sport: fixture.sport,
    home: fixture.home,
    away: fixture.away,
    league: fixture.league,
    kickoff: fixture.kickoff,
    homeRank: fixture.homeRank,
    awayRank: fixture.awayRank,
    homeForm: fixture.homeForm,
    awayForm: fixture.awayForm,
    h2hHome: fixture.h2h?.home,
    h2hDraw: fixture.h2h?.draw,
    h2hAway: fixture.h2h?.away,
    actualOutcome: fixture.actualOutcome,
  };
  for (const key of STAT_CSV_KEYS) flat[key] = fixture.stats?.[key];
  flat.surface = fixture.stats?.surface;
  flat.neutralVenue = fixture.stats?.neutralVenue;
  for (const [prefix, source] of [["sb", fixture.bookmakers?.sportybet], ["fc", fixture.bookmakers?.football]]) {
    flat[`${prefix}Home`] = source?.home;
    flat[`${prefix}Draw`] = source?.draw;
    flat[`${prefix}Away`] = source?.away;
  }
  return flat;
}

function downloadCsvTemplate() {
  const sample = {
    sport: "basketball", home: "Sample Home", away: "Sample Away", league: "Sample League", kickoff: "Preseason sample",
    homeRank: 4, awayRank: 9, homeForm: 4, awayForm: 2, h2hHome: 2, h2hDraw: 0, h2hAway: 1,
    homeOffRating: 115, awayOffRating: 108, homeDefRating: 110, awayDefRating: 112, sbHome: 1.75, sbAway: 2.05,
    actualOutcome: "",
  };
  const rows = [CSV_COLUMNS.join(","), CSV_COLUMNS.map((key) => quoteCsv(sample[key])).join(",")];
  downloadFile("silent-score-multisport-template.csv", `${rows.join("\n")}\n`);
  showToast("Multi-sport CSV template downloaded. Replace the synthetic example before use.");
}

function downloadHistoryTemplate() {
  const columns = [...CSV_COLUMNS.filter((key) => key !== "actualOutcome"), "actualOutcome"];
  const sample = {
    sport: "football", home: "Sample Home FC", away: "Sample Away FC", league: "Historical league", kickoff: "Pre-match snapshot date",
    homeRank: 5, awayRank: 10, homeForm: 9, awayForm: 5, h2hHome: 2, h2hDraw: 1, h2hAway: 1,
    sbHome: 1.8, sbDraw: 3.5, sbAway: 4.5, actualOutcome: "home",
  };
  downloadFile("silent-score-backtest-template.csv", `${columns.join(",")}\n${columns.map((key) => quoteCsv(sample[key])).join(",")}\n`);
  showToast("History template downloaded. Only enter features known before each event.");
}

function exportCustomFixtures() {
  if (!customFixtures.length) {
    showToast("There are no custom events to export yet. Synthetic demo rows are excluded.");
    return;
  }
  const rows = customFixtures.map((fixture) => {
    const flat = exportRow(fixture);
    return CSV_COLUMNS.map((key) => quoteCsv(flat[key])).join(",");
  });
  downloadFile("silent-score-events.csv", `${CSV_COLUMNS.join(",")}\n${rows.join("\n")}\n`);
  showToast("Your local events exported. Synthetic demo fixtures were excluded.");
}

function renderMetricCard(label, value, subtext, color = "") {
  return `<article class="qa-metric-card"><span>${esc(label)}</span><strong class="${color}">${esc(value)}</strong><small>${esc(subtext)}</small></article>`;
}

function renderValidation() {
  const empty = $("#backtest-empty");
  const container = $("#backtest-results");
  const report = evaluateForecasts(backtestRows);
  if (!report.count) {
    empty.hidden = false;
    container.hidden = true;
    container.innerHTML = "";
    return;
  }
  empty.hidden = true;
  container.hidden = false;
  const model = report.model;
  const market = report.market;
  const sportRows = Object.entries(report.bySport).map(([sportId, values]) => {
    const sport = SPORT_BY_ID[sportId];
    return `<tr><td><span class="sport-mini-tag">${esc(sport?.short ?? "SP")}</span>${esc(sport?.label ?? sportId)}</td><td>${values.model.count}</td><td>${(values.model.accuracy * 100).toFixed(1)}%</td><td>${values.model.brier.toFixed(4)}</td><td>${values.model.logLoss.toFixed(4)}</td><td>${values.market ? values.market.brier.toFixed(4) : "—"}</td></tr>`;
  }).join("");
  const calibrationRows = report.calibration.map((bin) => `<tr><td>${Math.round(bin.min * 100)}–${Math.round(bin.max * 100)}%</td><td>${bin.count}</td><td>${bin.count ? `${(bin.averagePredicted * 100).toFixed(1)}%` : "—"}</td><td>${bin.count ? `${(bin.observedHitRate * 100).toFixed(1)}%` : "—"}</td></tr>`).join("");
  const rejected = report.rejected.length ? `<div class="analysis-warning qa-rejected"><span class="warning-icon">!</span><p>${report.rejected.length} row(s) were excluded because their actualOutcome did not match the sport. Fix those rows and import them again.</p></div>` : "";
  container.innerHTML = `${rejected}
    <div class="qa-summary-grid">
      ${renderMetricCard("EVENTS SCORED", String(report.count), "per-sport figures below")}
      ${renderMetricCard("TOP-OUTCOME ACCURACY", `${(model.accuracy * 100).toFixed(1)}%`, "not a value or profit metric")}
      ${renderMetricCard("POOLED BRIER · DIAGNOSTIC", model.brier.toFixed(4), "use per-sport table; outcome counts differ")}
      ${renderMetricCard("POOLED LOG LOSS", model.logLoss.toFixed(4), "lower is better · penalizes confident misses")}
      ${renderMetricCard("POOLED MARKET BRIER", market ? market.brier.toFixed(4) : "—", market ? `${report.marketCount} event(s) with odds · diagnostic` : "historical odds unavailable")}
    </div>
    <div class="qa-grid">
      <section class="panel qa-table-panel"><div class="section-panel-heading"><div><div class="eyebrow">PER-SPORT REPORT</div><h3>Model vs available market baseline</h3></div><button class="delete-button" data-action="clear-backtest">Clear report</button></div><div class="market-table-wrap"><table class="market-table qa-table"><thead><tr><th>Sport</th><th>N</th><th>Accuracy</th><th>Brier ↓</th><th>Log loss ↓</th><th>Market Brier ↓</th></tr></thead><tbody>${sportRows}</tbody></table></div><p class="qa-table-note">Never compare two-way Brier values directly with football's three-way Brier; read each sport separately. Baseline is the normalized historical market consensus when present.</p></section>
      <section class="panel qa-table-panel"><div class="section-panel-heading"><div><div class="eyebrow">CALIBRATION CHECK</div><h3>Predicted vs observed</h3></div><span>TOP OUTCOME</span></div><div class="market-table-wrap"><table class="market-table qa-table"><thead><tr><th>Predicted bin</th><th>N</th><th>Mean p</th><th>Observed hit</th></tr></thead><tbody>${calibrationRows}</tbody></table></div></section>
    </div>
    <div class="analysis-warning qa-result-warning"><span class="warning-icon">i</span><p><strong>Not yet a trustworthy backtest.</strong> This report scores imported rows but cannot verify when the features were recorded, whether rows overlap training data, or whether the time split is independent. Record odds and inputs before start time; keep a locked test period.</p></div>`;
}

const LIVE_SPORT_LABELS = { football: "Football / soccer", basketball: "Basketball", tennis: "Tennis" };

function selectedLiveCompetitionKeys() {
  const groups = new Set(livePreferences.groups);
  const selected = new Set(livePreferences.competitionKeys);
  return liveCatalog.filter((competition) => groups.has(competition.sport) && selected.has(competition.key)).map((competition) => competition.key);
}

function setLiveStatus(message, tone = "neutral") {
  const status = $("#live-api-status");
  if (status) {
    status.className = `live-status-pill is-${tone}`;
    status.innerHTML = `<i></i> ${esc(message)}`;
  }
  renderProviderCard();
}

function renderProviderCard() {
  const keyState = $("#odds-api-key-state");
  const quotaState = $("#odds-api-quota-state");
  const syncState = $("#odds-api-sync-state");
  const badge = $("#odds-api-card-status");
  if (!keyState) return;
  keyState.textContent = STATIC_DEMO_ONLY ? "Disabled for public demo" : liveStatus?.configured ? "Configured · server only" : liveProviderState === "server-error" ? "Server not reachable" : "Not configured";
  const remaining = liveStatus?.lastRequestRemaining;
  const lastCost = liveStatus?.lastRequestCost;
  const hasRemaining = remaining !== null && remaining !== undefined && Number.isFinite(Number(remaining));
  const hasLastCost = lastCost !== null && lastCost !== undefined && Number.isFinite(Number(lastCost));
  quotaState.textContent = hasRemaining
    ? `${Number(remaining).toLocaleString()} remaining · last request ${hasLastCost ? Number(lastCost) : "—"} credit(s)`
    : "No quota header received yet";
  syncState.textContent = formatTimestamp(liveSyncAt ?? liveStatus?.lastSyncAt);
  if (badge) {
    const label = STATIC_DEMO_ONLY ? "PUBLIC DEMO · LIVE OFF" : liveStatus?.configured
      ? liveProviderState === "provider-error" ? "PROVIDER ERROR" : livePartialSync ? "PARTIAL SYNC" : liveFixtures.length ? "SYNCED · LIMITED SCOPE" : liveSyncAt ? "SYNCED · NO EVENTS" : "KEY CONFIGURED"
      : liveProviderState === "server-error" ? "SERVER OFFLINE" : "KEY REQUIRED";
    badge.className = `source-state ${STATIC_DEMO_ONLY ? "verify" : liveStatus?.configured ? liveProviderState === "provider-error" || livePartialSync ? "verify" : "online" : "verify"}`;
    badge.innerHTML = `<i></i> ${esc(label)}`;
  }
}

function updateLiveControls() {
  const region = $("#live-region");
  if (region) region.value = livePreferences.region;
  const visible = liveCatalog.filter((item) => livePreferences.groups.includes(item.sport));
  const selectedKeys = selectedLiveCompetitionKeys();
  const countLabel = $("#live-competition-count");
  if (countLabel) {
    countLabel.textContent = STATIC_DEMO_ONLY ? "Disabled in demo" : liveCatalog.length
      ? `${visible.length} shown · ${selectedKeys.length} selected`
      : liveCatalogBusy ? "Loading catalog…" : "Catalog not loaded";
  }
  const estimate = $("#live-credit-estimate");
  const maximum = Number(liveCatalogMeta?.maxCompetitionsPerSync) || 20;
  if (estimate) {
    estimate.textContent = STATIC_DEMO_ONLY ? "Not applicable" : selectedKeys.length
      ? selectedKeys.length > maximum ? `${selectedKeys.length} selected · cap is ${maximum}` : `≈ ${selectedKeys.length} credits / sync`
      : "Select competitions";
  }
  const loadButton = $("#load-live-catalog");
  if (loadButton) {
    loadButton.disabled = !liveStatus?.configured || liveCatalogBusy || liveFeedBusy;
    loadButton.textContent = liveCatalogBusy ? "Loading catalog…" : liveCatalog.length ? "Reload catalog" : "Load competitions";
  }
  const syncButton = $("#sync-live-feed");
  if (syncButton) {
    syncButton.disabled = !liveStatus?.configured || !liveCatalog.length || !selectedKeys.length || selectedKeys.length > maximum || liveCatalogBusy || liveFeedBusy;
    syncButton.textContent = liveFeedBusy ? "Fetching odds…" : "Sync selected fixtures & odds";
  }
  const clearButton = $("#clear-live-selections");
  if (clearButton) clearButton.disabled = !livePreferences.competitionKeys.length || liveFeedBusy || liveCatalogBusy;
  $$("[data-live-sport]").forEach((input) => { input.checked = livePreferences.groups.includes(input.dataset.liveSport); });
  const sportCaption = $("#live-sport-caption");
  if (sportCaption) sportCaption.textContent = STATIC_DEMO_ONLY ? "DEMO ONLY · LIVE SYNC DISABLED" : `SPORTS · ${livePreferences.groups.length} SELECTED / 3 AVAILABLE`;
  const setupNote = $("#live-setup-note");
  if (setupNote) setupNote.hidden = STATIC_DEMO_ONLY || Boolean(liveStatus?.configured) || liveProviderState === "server-error";
  const help = $("#live-feed-help");
  if (help) {
    help.textContent = STATIC_DEMO_ONLY ? "This public demo uses illustrative fixtures and prices only. No API key is present and no provider requests are made." : `About one h2h market credit per selected competition in one region is a planning estimate; provider quota headers/account usage are authoritative. Syncs are cached on this server for ${Number(liveStatus?.cacheMinutes) || 15} minutes. The catalog request is separate from odds syncing.`;
  }
  if (STATIC_DEMO_ONLY) {
    const region = $("#live-region");
    if (region) region.disabled = true;
    $$("[data-live-sport]").forEach((input) => { input.disabled = true; });
  }
  renderProviderCard();
}

function renderLiveCompetitions() {
  const container = $("#live-competition-list");
  if (!container) return;
  if (STATIC_DEMO_ONLY) {
    container.innerHTML = `<div class="live-empty">Competition lookup is disabled on this public demo. The dashboard’s sample fixtures remain available.</div>`;
    updateLiveControls();
    return;
  }
  if (!liveCatalog.length) {
    container.innerHTML = `<div class="live-empty">${liveCatalogBusy ? "Loading eligible competitions from the provider…" : liveProviderState === "server-error" ? "Start the app with npm start to use the server-side API proxy." : liveProviderState === "provider-error" ? "The provider catalog could not be loaded. Read the sync message above, then check the key/plan and retry." : liveStatus?.configured ? "No active competitions are in the supported pilot catalog. Reload or check the provider's current coverage." : "Load the provider catalog to see eligible competitions. The catalog request is separate from odds sync."}</div>`;
    updateLiveControls();
    return;
  }
  const visibleGroups = LIVE_SPORTS.filter((sport) => livePreferences.groups.includes(sport));
  if (!visibleGroups.length) {
    container.innerHTML = `<div class="live-empty">Select at least one provider sport above to show competitions.</div>`;
    updateLiveControls();
    return;
  }
  const selected = new Set(livePreferences.competitionKeys);
  container.innerHTML = visibleGroups.map((sport) => {
    const competitions = liveCatalog.filter((item) => item.sport === sport);
    return `<section class="live-competition-group"><div class="live-competition-group-heading"><strong>${esc(LIVE_SPORT_LABELS[sport])}</strong><span>${competitions.length} competition${competitions.length === 1 ? "" : "s"}</span></div><div class="live-competition-options">${competitions.length ? competitions.map((item) => `<label><input type="checkbox" data-live-competition="${esc(item.key)}" ${selected.has(item.key) ? "checked" : ""}><span>${esc(item.title)}</span><small>${esc(item.key)}</small></label>`).join("") : `<p class="live-empty">No active competitions listed for this sport.</p>`}</div></section>`;
  }).join("");
  updateLiveControls();
}

function showLiveResult(content, tone = "neutral") {
  const result = $("#live-feed-result");
  if (!result) return;
  result.hidden = !content;
  result.className = `live-feed-result is-${tone}`;
  result.innerHTML = content;
}

async function requestApiJson(url) {
  let response;
  try {
    response = await fetch(url, { method: "GET", headers: { Accept: "application/json" }, cache: "no-store", credentials: "same-origin" });
  } catch {
    const error = new Error("The local API server could not be reached. Start Silent SCORE with npm start and retry.");
    error.status = 0;
    throw error;
  }
  let payload;
  try { payload = await response.json(); }
  catch { payload = {}; }
  if (!response.ok) {
    const error = new Error(payload.error || `The local API returned HTTP ${response.status}.`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function updateQuotaFromPayload(payload = {}) {
  if (!liveStatus) liveStatus = { provider: "The Odds API", configured: true };
  const quota = payload.quota ?? payload;
  liveStatus = {
    ...liveStatus,
    lastRequestRemaining: quota.remaining ?? payload.lastRequestRemaining ?? liveStatus.lastRequestRemaining,
    lastRequestUsed: quota.used ?? payload.lastRequestUsed ?? liveStatus.lastRequestUsed,
    lastRequestCost: quota.lastRequestCost ?? payload.lastRequestCost ?? liveStatus.lastRequestCost,
    lastSyncAt: liveSyncAt ?? payload.lastSyncAt ?? liveStatus.lastSyncAt,
  };
  renderProviderCard();
}

async function refreshProviderStatus() {
  if (STATIC_DEMO_ONLY) {
    liveStatus = { provider: "The Odds API", configured: false };
    liveProviderState = "key-missing";
    liveLastError = "";
    const title = $("#live-feed-title");
    const description = $("#live-feed-description");
    if (title) title.textContent = "Live odds are disabled in this demo";
    if (description) description.textContent = "This public website is for previewing the dashboard with synthetic sample data only.";
    setLiveStatus("PUBLIC DEMO · LIVE ODDS DISABLED", "warning");
    showLiveResult("<strong>Demo-only website.</strong> No API key is shipped and no live odds requests are made.", "warning");
    renderLiveCompetitions();
    updateLiveSummary();
    updateLiveControls();
    return;
  }
  liveProviderState = "checking";
  setLiveStatus("Checking local API server", "neutral");
  updateLiveControls();
  try {
    liveStatus = await requestApiJson("/api/status");
    if (!liveStatus.configured) {
      liveProviderState = "key-missing";
      setLiveStatus("API key required · demo data remains separate", "warning");
      renderLiveCompetitions();
      updateLiveSummary();
      updateLiveControls();
      return;
    }
    liveProviderState = "ready";
    if (!hasSavedLivePreferences && liveStatus.region) livePreferences.region = liveStatus.region;
    saveLivePreferences();
    setLiveStatus("Server key configured · load competitions", "ready");
    updateLiveSummary();
    updateLiveControls();
    await loadLiveCatalog();
  } catch (error) {
    liveProviderState = "server-error";
    liveLastError = error.message;
    setLiveStatus("Local Node server unavailable", "error");
    renderLiveCompetitions();
    showLiveResult(`<strong>Live feed unavailable.</strong> ${esc(error.message)} Demo data remains clearly labelled.`, "error");
    updateLiveSummary();
    updateLiveControls();
  }
}

async function loadLiveCatalog() {
  if (!liveStatus?.configured || liveCatalogBusy || liveFeedBusy) return;
  liveCatalogBusy = true;
  setLiveStatus("Loading provider competition catalog", "neutral");
  renderLiveCompetitions();
  updateLiveControls();
  try {
    liveCatalogMeta = await requestApiJson("/api/sports");
    liveCatalog = normalizeTheOddsCatalog(liveCatalogMeta.sports);
    const validKeys = new Set(liveCatalog.map((item) => item.key));
    livePreferences.competitionKeys = livePreferences.competitionKeys.filter((key) => validKeys.has(key));
    saveLivePreferences();
    liveProviderState = "ready";
    if (!liveFixtures.length) liveLastError = "";
    const count = liveCatalog.length;
    setLiveStatus(count ? `Key ready · ${count} competitions available` : "Key ready · no pilot competitions listed", count ? "ready" : "warning");
    showLiveResult(count
      ? `<strong>Catalog loaded.</strong> ${count} active match competitions are available across the supported provider sports. Choose only the competitions you want to request; a sync is capped at ${Number(liveCatalogMeta.maxCompetitionsPerSync) || 20}.`
      : `<strong>No supported competitions found.</strong> Check the provider's live sport catalog and key/plan access.`, count ? "ready" : "warning");
  } catch (error) {
    liveProviderState = "provider-error";
    liveLastError = error.message;
    setLiveStatus("Could not load provider catalog", "error");
    showLiveResult(`<strong>Catalog request failed.</strong> ${esc(error.message)} Check the key, provider plan and server logs, then retry.`, "error");
  } finally {
    liveCatalogBusy = false;
    renderLiveCompetitions();
    updateLiveSummary();
    updateLiveControls();
  }
}

function syncLivePreferencesFromControls() {
  const region = $("#live-region")?.value;
  if (region) livePreferences.region = region;
  livePreferences.groups = $$("[data-live-sport]:checked").map((input) => input.dataset.liveSport).filter((group) => LIVE_SPORTS.includes(group));
  const selected = $$("[data-live-competition]:checked").map((input) => input.dataset.liveCompetition);
  const visibleKeys = new Set(liveCatalog.filter((item) => livePreferences.groups.includes(item.sport)).map((item) => item.key));
  livePreferences.competitionKeys = [...new Set([
    ...livePreferences.competitionKeys.filter((key) => !visibleKeys.has(key)),
    ...selected,
  ])];
  saveLivePreferences();
}

async function syncLiveFeed() {
  if (liveFeedBusy || !liveStatus?.configured) return;
  syncLivePreferencesFromControls();
  const keys = selectedLiveCompetitionKeys();
  const maximum = Number(liveCatalogMeta?.maxCompetitionsPerSync) || 20;
  if (!keys.length) {
    showLiveResult("<strong>Select a competition first.</strong> Tick one or more eligible leagues above.", "warning");
    return;
  }
  if (keys.length > maximum) {
    showLiveResult(`<strong>Sync limit exceeded.</strong> Select no more than ${maximum} competitions for one request to help protect the monthly credits.`, "warning");
    return;
  }
  liveFeedBusy = true;
  liveLastError = "";
  setLiveStatus(`Fetching ${keys.length} competition${keys.length === 1 ? "" : "s"} from provider`, "neutral");
  updateLiveControls();
  try {
    const params = new URLSearchParams({ region: livePreferences.region, keys: keys.join(",") });
    const payload = await requestApiJson(`/api/odds?${params.toString()}`);
    const failures = Array.isArray(payload.failures) ? payload.failures : [];
    livePartialSync = failures.length > 0;
    liveSyncAt = payload.syncedAt ?? new Date().toISOString();
    liveFixtures = normalizeTheOddsEvents(payload.events, liveCatalog).map((fixture) => ({
      ...fixture,
      liveSyncAt,
      selectedRegion: payload.region,
      providerCacheHit: Boolean(payload.cacheHit),
    }));
    liveProviderState = "ready";
    updateQuotaFromPayload(payload.quota);
    activeFixtureId = liveFixtures[0]?.id ?? activeFixtureId;
    analysisSportFilter = "all";
    rebuildFixtureList();
    renderOverview();
    renderAnalysis();
    const quoteCount = liveFixtures.filter((fixture) => Object.keys(fixture.bookmakers?.oddsApi ?? {}).length > 0).length;
    const cacheNote = payload.cacheHit ? ` Cached server response (${payload.cacheMinutes ?? 15} min window).` : "";
    const failureHtml = failures.length
      ? `<ul>${failures.map((failure) => `<li>${esc(failure.competition ?? failure.sportKey ?? "Competition")}: ${esc(failure.message ?? "request failed")}</li>`).join("")}</ul>`
      : "";
    const quotaText = payload.quota?.remaining !== null && payload.quota?.remaining !== undefined && Number.isFinite(Number(payload.quota.remaining)) ? ` Provider reports ${Number(payload.quota.remaining).toLocaleString()} request credits remaining.` : " Provider quota headers were not included.";
    const syncCopy = liveFixtures.length
      ? `<strong>${liveFixtures.length} provider event${liveFixtures.length === 1 ? "" : "s"} received</strong> across ${payload.fetchedCompetitions} of ${payload.requestedCompetitions} selected competitions; ${quoteCount} event${quoteCount === 1 ? "" : "s"} include at least one complete h2h price set.${cacheNote}${quotaText}`
      : `<strong>Sync completed, but no upcoming events were returned</strong> across ${payload.fetchedCompetitions} of ${payload.requestedCompetitions} selected competitions.${cacheNote}${quotaText}`;
    setLiveStatus(failures.length ? "Partial sync · check competition errors" : liveFixtures.length ? `${liveFixtures.length} provider events synced` : "Sync complete · no upcoming events", failures.length || !liveFixtures.length ? "warning" : "ready");
    showLiveResult(`${syncCopy}${failureHtml}`, failures.length || !liveFixtures.length ? "warning" : "ready");
    updateLiveSummary();
  } catch (error) {
    liveLastError = error.message;
    livePartialSync = false;
    liveProviderState = "provider-error";
    setLiveStatus("Odds sync failed · previous data retained", "error");
    showLiveResult(`<strong>Could not refresh selected competitions.</strong> ${esc(error.message)}${liveFixtures.length ? " Previously synced events remain visible and may be stale." : " Demo data remains separate; no synthetic event is relabelled as live."}`, "error");
    if (error.payload) updateQuotaFromPayload(error.payload);
  } finally {
    liveFeedBusy = false;
    renderLiveCompetitions();
    updateLiveSummary();
    updateLiveControls();
    if (activePage === "analysis") renderAnalysis();
    if (activePage === "overview") renderOverview();
  }
}

function handleClick(event) {
  const pageButton = event.target.closest("[data-page]");
  if (pageButton) { switchPage(pageButton.dataset.page); return; }
  const actionButton = event.target.closest("[data-action]");
  if (actionButton) {
    if (actionButton.dataset.action === "open-analyzer") openDialog();
    if (actionButton.dataset.action === "delete-fixture") deleteFixture(actionButton.dataset.fixtureId);
    if (actionButton.dataset.action === "clear-backtest") clearBacktest();
    if (actionButton.dataset.action === "focus-live-feed") {
      switchPage("overview");
      setTimeout(() => $("#live-feed-title")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
    return;
  }
  const sportButton = event.target.closest("[data-sport-filter]");
  if (sportButton) {
    sportFilter = sportButton.dataset.sportFilter;
    renderOverview();
    return;
  }
  const filterButton = event.target.closest("[data-filter]");
  if (filterButton) {
    activeFilter = filterButton.dataset.filter;
    $$("[data-filter]").forEach((button) => button.classList.toggle("active", button.dataset.filter === activeFilter));
    renderOverview();
    return;
  }
  const fixtureButton = event.target.closest("[data-fixture-id]");
  if (fixtureButton) {
    activeFixtureId = fixtureButton.dataset.fixtureId;
    renderAnalysis();
  }
}

function deleteFixture(id) {
  const target = customFixtures.find((fixture) => fixture.id === id);
  if (!target) return;
  customFixtures = customFixtures.filter((fixture) => fixture.id !== id);
  saveFixtures();
  rebuildFixtureList();
  renderAnalysis();
  renderOverview();
  showToast(`${target.home} vs ${target.away} removed from this browser.`);
}

function clearBacktest() {
  backtestRows = [];
  saveBacktest();
  renderValidation();
  showToast("Local QA report cleared.");
}

function init() {
  rebuildFixtureList();
  const sportSelect = $("#fixture-sport");
  sportSelect.innerHTML = SPORTS.map((sport) => `<option value="${sport.id}">${sport.label}</option>`).join("");
  renderSportInputs("football");
  renderOverview();
  renderAnalysis();
  renderValidation();
  document.addEventListener("click", handleClick);
  $("#analysis-form").addEventListener("submit", submitFixture);
  $("#fixture-sport").addEventListener("change", (event) => renderSportInputs(event.target.value));
  $("#analysis-sport-filter").addEventListener("change", (event) => {
    analysisSportFilter = event.target.value;
    renderAnalysis();
  });
  $("#close-dialog").addEventListener("click", closeDialog);
  $("#add-dialog").addEventListener("click", (event) => { if (event.target === $("#add-dialog")) closeDialog(); });
  $("#export-button").addEventListener("click", exportCustomFixtures);
  $("#import-button").addEventListener("click", () => $("#csv-input").click());
  $("#csv-input").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (file) await importCsvFile(file);
    event.target.value = "";
  });
  $("#download-template").addEventListener("click", downloadCsvTemplate);
  $("#download-template-2").addEventListener("click", downloadCsvTemplate);
  $("#backtest-import-button").addEventListener("click", () => $("#backtest-csv-input").click());
  $("#backtest-csv-input").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (file) await importBacktestFile(file);
    event.target.value = "";
  });
  $("#history-template-button").addEventListener("click", downloadHistoryTemplate);
  $("#history-template-link").addEventListener("click", downloadHistoryTemplate);
  $("#load-live-catalog").addEventListener("click", () => { void loadLiveCatalog(); });
  $("#sync-live-feed").addEventListener("click", () => { void syncLiveFeed(); });
  $("#live-region").addEventListener("change", () => {
    syncLivePreferencesFromControls();
    updateLiveControls();
    showLiveResult(`<strong>Region changed to ${esc(livePreferences.region.toUpperCase())}.</strong> Sync when ready; this is not a Nigeria-specific bookmaker market.`, "neutral");
  });
  $("#clear-live-selections").addEventListener("click", () => {
    livePreferences.competitionKeys = [];
    saveLivePreferences();
    renderLiveCompetitions();
    showLiveResult("Competition selection cleared. No odds requests were made.", "neutral");
  });
  document.addEventListener("change", (event) => {
    if (event.target.matches("[data-live-sport], [data-live-competition]")) {
      syncLivePreferencesFromControls();
      renderLiveCompetitions();
    }
  });
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      customFixtures = loadJson(STORAGE_KEY, []);
      rebuildFixtureList(); renderOverview(); renderAnalysis();
    }
    if (event.key === BACKTEST_KEY) {
      backtestRows = loadJson(BACKTEST_KEY, []); renderValidation();
    }
    if (event.key === LIVE_PREFERENCES_KEY && event.newValue) {
      const nextPreferences = loadJson(LIVE_PREFERENCES_KEY, DEFAULT_LIVE_PREFERENCES);
      if (nextPreferences && typeof nextPreferences === "object") {
        livePreferences = {
          region: ["eu", "uk", "us", "us2", "au", "us_dfs", "us_ex", "au_ex"].includes(nextPreferences.region) ? nextPreferences.region : livePreferences.region,
          groups: Array.isArray(nextPreferences.groups) ? nextPreferences.groups.filter((group) => LIVE_SPORTS.includes(group)) : livePreferences.groups,
          competitionKeys: Array.isArray(nextPreferences.competitionKeys) ? nextPreferences.competitionKeys : livePreferences.competitionKeys,
        };
        renderLiveCompetitions();
        updateLiveSummary();
      }
    }
  });
  void refreshProviderStatus();
}

init();
