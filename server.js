import http from "node:http";
import { existsSync, readFileSync, createReadStream, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeTheOddsCatalog } from "./src/live.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const API_BASE = "https://api.the-odds-api.com/v4";
const PORT = Number(process.env.PORT) || 4173;
const ALLOWED_REGIONS = new Set(["eu", "uk", "us", "us2", "au", "us_dfs", "us_ex", "au_ex"]);
const GROUPS = Object.freeze({ football: "Soccer", basketball: "Basketball", tennis: "Tennis" });
const MONTHLY_FREE_CREDITS = 500;
const MAX_COMPETITIONS_PER_SYNC = 20;
const CATALOG_CACHE_MS = 12 * 60 * 60 * 1000;
const ODDS_CACHE_MS = 15 * 60 * 1000;
const API_TIMEOUT_MS = 12_000;

function loadLocalEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const name = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (name && process.env[name] === undefined) process.env[name] = value;
  }
}

loadLocalEnv();
const API_KEY = String(process.env.THE_ODDS_API_KEY ?? "").trim();
const configuredRegion = String(process.env.THE_ODDS_API_REGION ?? "eu").trim().toLowerCase();
const DEFAULT_REGION = ALLOWED_REGIONS.has(configuredRegion) ? configuredRegion : "eu";
const oddsCache = new Map();
const pendingOddsRequests = new Map();
let catalogCache = null;
let catalogCachedAt = 0;
let lastRequestRemaining = null;
let lastRequestUsed = null;
let lastRequestCost = null;
let lastSyncAt = null;

class ProviderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(body);
}

function getProviderUrl(pathname, params = {}) {
  const url = new URL(`${API_BASE}${pathname}`);
  url.searchParams.set("apiKey", API_KEY);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return url;
}

function captureQuota(response) {
  const remaining = Number(response.headers.get("x-requests-remaining"));
  const used = Number(response.headers.get("x-requests-used"));
  const last = Number(response.headers.get("x-requests-last"));
  if (Number.isFinite(remaining)) lastRequestRemaining = remaining;
  if (Number.isFinite(used)) lastRequestUsed = used;
  if (Number.isFinite(last)) lastRequestCost = last;
}

async function fetchProviderJson(url) {
  let response;
  try {
    response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  } catch {
    throw new ProviderError(502, "The Odds API could not be reached from this server. Check network access and try again.");
  }
  captureQuota(response);
  if (!response.ok) {
    if (response.status === 401) throw new ProviderError(401, "The API key was rejected. Check THE_ODDS_API_KEY in your local .env file.");
    if (response.status === 403) throw new ProviderError(403, "The provider denied this request. Check account status and plan access.");
    if (response.status === 429) throw new ProviderError(429, "The provider rate limit or monthly credit allowance was reached. Check your account dashboard before retrying.");
    throw new ProviderError(502, `The provider returned HTTP ${response.status}. Try again later.`);
  }
  const text = await response.text();
  if (text.length > 5_000_000) throw new ProviderError(502, "The provider response was too large to process safely.");
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError(502, "The provider returned data that could not be parsed.");
  }
}

function requireApiKey() {
  if (!API_KEY) throw new ProviderError(503, "No API key is configured. Copy .env.example to .env, add THE_ODDS_API_KEY, then restart the server.");
}

async function getSportsCatalog() {
  requireApiKey();
  if (catalogCache && Date.now() - catalogCachedAt < CATALOG_CACHE_MS) return catalogCache;
  const data = await fetchProviderJson(getProviderUrl("/sports", { all: "true" }));
  if (!Array.isArray(data)) throw new ProviderError(502, "The provider returned an invalid sport catalog.");
  catalogCache = normalizeTheOddsCatalog(data);
  catalogCachedAt = Date.now();
  return catalogCache;
}

function statusPayload() {
  return {
    provider: "The Odds API",
    configured: Boolean(API_KEY),
    region: ALLOWED_REGIONS.has(DEFAULT_REGION) ? DEFAULT_REGION : "eu",
    monthlyFreeCredits: MONTHLY_FREE_CREDITS,
    lastRequestRemaining,
    lastRequestUsed,
    lastRequestCost,
    lastSyncAt,
    cacheMinutes: ODDS_CACHE_MS / 60_000,
    catalogCacheHours: CATALOG_CACHE_MS / 3_600_000,
  };
}

function parseCompetitionKeys(value, catalog) {
  const keys = [...new Set(String(value ?? "").split(",").map((key) => key.trim()).filter(Boolean))];
  if (!keys.length) throw new ProviderError(400, "Select at least one competition before syncing.");
  if (keys.length > MAX_COMPETITIONS_PER_SYNC) {
    throw new ProviderError(400, `Sync at most ${MAX_COMPETITIONS_PER_SYNC} competitions at once to help protect the monthly credit allowance.`);
  }
  const available = new Set(catalog.map((sport) => sport.key));
  if (keys.some((key) => !available.has(key))) throw new ProviderError(400, "A selected competition is not in the current active sport catalog. Reload the catalog and select again.");
  return keys;
}

function parseRegion(value) {
  const region = String(value ?? DEFAULT_REGION).trim().toLowerCase();
  if (!ALLOWED_REGIONS.has(region)) throw new ProviderError(400, "Choose a supported region: eu, uk, us, us2, au, us_dfs, us_ex or au_ex. There is no Nigeria region in this provider's supported region list.");
  return region;
}

async function runLimited(items, limit, task) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await task(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function getOddsForKeys(searchParams) {
  requireApiKey();
  const region = parseRegion(searchParams.get("region"));
  const catalog = await getSportsCatalog();
  const keys = parseCompetitionKeys(searchParams.get("keys"), catalog);
  const catalogByKey = new Map(catalog.map((sport) => [sport.key, sport]));
  const selectedSports = keys.map((key) => catalogByKey.get(key));
  const groups = [...new Set(selectedSports.map((sport) => sport.sport))];
  const cacheKey = `${region}:${keys.slice().sort().join(",")}`;
  const cached = oddsCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < ODDS_CACHE_MS) {
    return { ...cached.payload, cacheHit: true, cacheMinutes: ODDS_CACHE_MS / 60_000 };
  }
  const pending = pendingOddsRequests.get(cacheKey);
  if (pending) return { ...(await pending), cacheHit: true, sharedRequest: true, cacheMinutes: ODDS_CACHE_MS / 60_000 };

  const request = (async () => {
    const events = [];
    const failures = [];
    let stopAfterQuotaError = false;
    const results = await runLimited(selectedSports, 3, async (sport) => {
      if (stopAfterQuotaError) {
        failures.push({
          sportKey: sport.key,
          competition: sport.title,
          message: "Skipped after an earlier provider rejection to avoid spending more credits.",
          status: 429,
        });
        return null;
      }
      try {
        const data = await fetchProviderJson(getProviderUrl(`/sports/${encodeURIComponent(sport.key)}/odds`, {
          regions: region,
          markets: "h2h",
          oddsFormat: "decimal",
          dateFormat: "iso",
        }));
        if (!Array.isArray(data)) throw new ProviderError(502, "The provider returned an invalid odds response.");
        for (const event of data) {
          events.push({ ...event, sport_key: sport.key, sport_title: event.sport_title ?? sport.title });
        }
        return sport.key;
      } catch (error) {
        const providerError = error instanceof ProviderError ? error : new ProviderError(502, "A competition request failed.");
        failures.push({ sportKey: sport.key, competition: sport.title, message: providerError.message, status: providerError.status });
        if ([401, 403, 429].includes(providerError.status)) stopAfterQuotaError = true;
        return null;
      }
    });
    const fetchedKeys = results.filter(Boolean);
    const payload = {
      provider: "The Odds API",
      region,
      groups,
      selectedCompetitions: selectedSports.map(({ key, title, sport }) => ({ key, title, sport })),
      events,
      fetchedCompetitions: fetchedKeys.length,
      requestedCompetitions: selectedSports.length,
      estimatedCredits: selectedSports.length,
      creditEstimateNote: "Approximation for one h2h market and one region; provider quota headers/account usage are authoritative.",
      failures,
      quota: { remaining: lastRequestRemaining, used: lastRequestUsed, lastRequestCost },
      syncedAt: new Date().toISOString(),
      cacheHit: false,
      cacheMinutes: ODDS_CACHE_MS / 60_000,
    };
    lastSyncAt = payload.syncedAt;
    if (failures.length === 0) oddsCache.set(cacheKey, { cachedAt: Date.now(), payload });
    if (failures.length && !events.length && fetchedKeys.length === 0) {
      const firstError = failures[0];
      throw new ProviderError(firstError.status, firstError.message);
    }
    return payload;
  })();
  pendingOddsRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    pendingOddsRequests.delete(cacheKey);
  }
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
};

async function handleApi(request, response, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "Only GET requests are supported." }));
    return;
  }
  try {
    if (url.pathname === "/api/status") {
      sendJson(response, 200, statusPayload());
      return;
    }
    if (url.pathname === "/api/sports") {
      const catalog = await getSportsCatalog();
      const counts = Object.fromEntries(Object.keys(GROUPS).map((group) => [group, catalog.filter((sport) => sport.sport === group).length]));
      sendJson(response, 200, {
        provider: "The Odds API",
        sports: catalog,
        counts,
        maxCompetitionsPerSync: MAX_COMPETITIONS_PER_SYNC,
        monthlyFreeCredits: MONTHLY_FREE_CREDITS,
        region: DEFAULT_REGION,
        supportedRegions: [...ALLOWED_REGIONS],
        catalogUpdatedAt: new Date(catalogCachedAt).toISOString(),
        lastRequestRemaining,
      });
      return;
    }
    if (url.pathname === "/api/odds") {
      const payload = await getOddsForKeys(url.searchParams);
      sendJson(response, 200, payload);
      return;
    }
    sendJson(response, 404, { error: "Unknown API route." });
  } catch (error) {
    const providerError = error instanceof ProviderError ? error : new ProviderError(500, "An unexpected server error occurred.");
    sendJson(response, providerError.status, { error: providerError.message, ...statusPayload() });
  }
}

function serveStatic(request, response, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
    response.end("Method not allowed.");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400); response.end("Bad request."); return;
  }
  if (pathname.includes("\0")) { response.writeHead(400); response.end("Bad request."); return; }
  if (pathname === "/") pathname = "/index.html";
  const segments = pathname.split(/[\\/]+/).filter(Boolean);
  if (segments.some((segment) => segment.startsWith("."))) { response.writeHead(404); response.end("Not found."); return; }
  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) { response.writeHead(403); response.end("Forbidden."); return; }
  let stats;
  try { stats = statSync(filePath); } catch { response.writeHead(404); response.end("Not found."); return; }
  if (!stats.isFile()) { response.writeHead(404); response.end("Not found."); return; }
  const headers = {
    "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": stats.size,
    "Cache-Control": path.extname(filePath) === ".html" ? "no-cache" : "public, max-age=300",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
  response.writeHead(200, headers);
  if (request.method === "HEAD") response.end();
  else createReadStream(filePath).pipe(response);
}

const server = http.createServer((request, response) => {
  let url;
  try { url = new URL(request.url ?? "/", "http://silent-score.local"); }
  catch { response.writeHead(400); response.end("Bad request."); return; }
  if (url.pathname.startsWith("/api/")) {
    void handleApi(request, response, url);
    return;
  }
  serveStatic(request, response, url);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Silent SCORE running on http://0.0.0.0:${PORT}`);
  console.log(API_KEY ? "The Odds API key is configured in the server environment." : "The Odds API key is not configured; demo data remains available.");
});
