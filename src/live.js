const SPORT_BY_PROVIDER_GROUP = Object.freeze({
  soccer: "football",
  football: "football",
  basketball: "basketball",
  tennis: "tennis",
});

function positiveOdds(value) {
  const odds = Number(value);
  return Number.isFinite(odds) && odds > 1 ? odds : null;
}

function normalizeProviderGroup(group, key = "") {
  const groupKey = String(group ?? "").trim().toLowerCase();
  if (SPORT_BY_PROVIDER_GROUP[groupKey]) return SPORT_BY_PROVIDER_GROUP[groupKey];
  const keyPrefix = String(key).toLowerCase().split("_")[0];
  return SPORT_BY_PROVIDER_GROUP[keyPrefix] ?? null;
}

/** Keep only active match/league keys for the three user-approved sports. */
export function normalizeTheOddsCatalog(catalog) {
  if (!Array.isArray(catalog)) return [];
  return catalog.flatMap((item) => {
    if (!item || typeof item !== "object" || item.active === false) return [];
    const key = String(item.key ?? "").trim();
    const sport = normalizeProviderGroup(item.group, key);
    if (!key || !sport || /(?:_winner|_outright|_championship_winner)$/i.test(key)) return [];
    return [{
      key,
      sport,
      title: String(item.title ?? item.description ?? key),
      group: String(item.group ?? ""),
    }];
  });
}

function normalizeBookmakerOdds(bookmaker, event, sport) {
  const market = (bookmaker.markets ?? []).find((entry) => entry?.key === "h2h");
  if (!market || !Array.isArray(market.outcomes)) return null;
  const homeName = String(event.home_team ?? "").trim().toLocaleLowerCase();
  const awayName = String(event.away_team ?? "").trim().toLocaleLowerCase();
  const prices = {};
  for (const outcome of market.outcomes) {
    const name = String(outcome?.name ?? "").trim().toLocaleLowerCase();
    const price = positiveOdds(outcome?.price);
    if (price === null) continue;
    if (name === homeName) prices.home = price;
    else if (name === awayName) prices.away = price;
    else if (["draw", "tie", "x"].includes(name)) prices.draw = price;
  }
  const complete = sport === "football"
    ? ["home", "draw", "away"].every((key) => prices[key] !== undefined)
    : ["home", "away"].every((key) => prices[key] !== undefined);
  if (!complete) return null;
  return prices;
}

function formatKickoff(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value ?? "Time unavailable");
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** Convert The Odds API v4 events to the Silent SCORE fixture shape. */
export function normalizeTheOddsEvents(events, catalog) {
  if (!Array.isArray(events)) return [];
  const sportsByKey = new Map(normalizeTheOddsCatalog(catalog).map((sport) => [sport.key, sport]));
  return events.flatMap((event) => {
    if (!event || typeof event !== "object") return [];
    const sportInfo = sportsByKey.get(String(event.sport_key ?? ""));
    if (!sportInfo || !String(event.home_team ?? "").trim() || !String(event.away_team ?? "").trim()) return [];
    const oddsApiBooks = {};
    for (const bookmaker of event.bookmakers ?? []) {
      const title = String(bookmaker?.title ?? bookmaker?.key ?? "").trim();
      if (!title) continue;
      const prices = normalizeBookmakerOdds(bookmaker, event, sportInfo.sport);
      if (prices) oddsApiBooks[title] = prices;
    }
    return [{
      id: `odds-api:${String(event.id ?? `${event.sport_key}:${event.home_team}:${event.away_team}`)}`,
      sourceEventId: String(event.id ?? ""),
      sport: sportInfo.sport,
      home: String(event.home_team).trim(),
      away: String(event.away_team).trim(),
      league: String(event.sport_title ?? sportInfo.title),
      kickoff: formatKickoff(event.commence_time),
      kickoffISO: event.commence_time ?? null,
      homeRank: null,
      awayRank: null,
      homeForm: null,
      awayForm: null,
      h2h: { home: 0, draw: 0, away: 0 },
      stats: {},
      bookmakers: { oddsApi: oddsApiBooks },
      isDemo: false,
      isLiveData: true,
      dataProvider: "The Odds API",
    }];
  });
}

export function estimateTheOddsCredits(catalog, selectedSports = ["football", "basketball", "tennis"]) {
  const selected = new Set(selectedSports);
  return normalizeTheOddsCatalog(catalog).filter((sport) => selected.has(sport.sport)).length;
}
