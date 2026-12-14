import { SPORT_BY_ID } from "./data.js";

const MANUAL_SOURCE_KEYS = ["sportybet", "football"];
const FOOTBALL_OUTCOMES = ["home", "draw", "away"];
const TWO_WAY_OUTCOMES = ["home", "away"];
const MAX_GOALS = 9;
const SPORT_WEIGHTS = {
  basketball: { rank: 0.52, form: 0.50, h2h: 0.12, venue: 0.13 },
  tennis: { rank: 0.56, form: 0.48, h2h: 0.10, venue: 0.025 },
  snooker: { rank: 0.50, form: 0.43, h2h: 0.10, venue: 0.045 },
  "table-tennis": { rank: 0.54, form: 0.46, h2h: 0.09, venue: 0.035 },
  darts: { rank: 0.48, form: 0.43, h2h: 0.08, venue: 0.025 },
};

function asFinite(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function outcomesFor(sport) {
  return sport === "football" ? FOOTBALL_OUTCOMES : TWO_WAY_OUTCOMES;
}

function validOdds(odds, outcomes) {
  return Boolean(odds && outcomes.every((key) => {
    const value = asFinite(odds[key]);
    return value !== null && value > 1;
  }));
}

function normalizeOddsForSport(odds, sport) {
  const outcomes = outcomesFor(sport);
  if (!validOdds(odds, outcomes)) return null;
  const inverse = Object.fromEntries(outcomes.map((key) => [key, 1 / Number(odds[key])]));
  const overround = outcomes.reduce((sum, key) => sum + inverse[key], 0);
  if (!Number.isFinite(overround) || overround <= 0) return null;
  return {
    probabilities: Object.fromEntries(outcomes.map((key) => [key, inverse[key] / overround])),
    overround,
  };
}

/** Remove proportional bookmaker margin from one complete decimal football 1X2 price set. */
export function normalizeThreeWayOdds(odds) {
  return normalizeOddsForSport(odds, "football");
}

export function normalizeTwoWayOdds(odds) {
  return normalizeOddsForSport(odds, "basketball");
}

function getMarketConsensus(fixture) {
  const sport = SPORT_BY_ID[fixture.sport] ? fixture.sport : "football";
  const outcomes = outcomesFor(sport);
  const sources = [];
  for (const key of MANUAL_SOURCE_KEYS) {
    const entry = fixture?.bookmakers?.[key];
    const normalized = normalizeOddsForSport(entry, sport);
    if (normalized) sources.push({ key, name: key, odds: entry, ...normalized });
  }
  const apiBooks = fixture?.bookmakers?.oddsApi;
  if (apiBooks && typeof apiBooks === "object" && !Array.isArray(apiBooks)) {
    for (const [name, entry] of Object.entries(apiBooks)) {
      const normalized = normalizeOddsForSport(entry, sport);
      if (normalized) sources.push({ key: "oddsApi", name, odds: entry, ...normalized });
    }
  }
  if (!sources.length) return { probabilities: null, sources, outcomes };
  const probabilities = Object.fromEntries(outcomes.map((outcome) => [
    outcome,
    sources.reduce((sum, source) => sum + source.probabilities[outcome], 0) / sources.length,
  ]));
  return { probabilities, sources, outcomes };
}

function poissonMass(goals, mean) {
  let value = Math.exp(-mean);
  for (let index = 1; index <= goals; index += 1) value *= mean / index;
  return value;
}

function scoreDistribution(expectedHomeGoals, expectedAwayGoals) {
  const matrix = [];
  let total = 0;
  for (let home = 0; home <= MAX_GOALS; home += 1) {
    matrix[home] = [];
    for (let away = 0; away <= MAX_GOALS; away += 1) {
      const probability = poissonMass(home, expectedHomeGoals) * poissonMass(away, expectedAwayGoals);
      matrix[home][away] = probability;
      total += probability;
    }
  }
  if (total > 0) {
    for (let home = 0; home <= MAX_GOALS; home += 1) {
      for (let away = 0; away <= MAX_GOALS; away += 1) matrix[home][away] /= total;
    }
  }
  return matrix;
}

function sumScoreMatrix(matrix, predicate) {
  let sum = 0;
  for (let home = 0; home < matrix.length; home += 1) {
    for (let away = 0; away < matrix[home].length; away += 1) {
      if (predicate(home, away)) sum += matrix[home][away];
    }
  }
  return sum;
}

function normalizeMap(probabilities, keys) {
  const total = keys.reduce((sum, key) => sum + probabilities[key], 0);
  return Object.fromEntries(keys.map((key) => [key, probabilities[key] / total]));
}

function h2hSignal(fixture) {
  const h2h = fixture.h2h ?? {};
  const home = Math.max(0, asFinite(h2h.home) ?? 0);
  const away = Math.max(0, asFinite(h2h.away) ?? 0);
  const total = home + Math.max(0, asFinite(h2h.draw) ?? 0) + away;
  return total ? clamp((home - away) / total, -1, 1) : 0;
}

function rankSignal(fixture) {
  const home = asFinite(fixture.homeRank);
  const away = asFinite(fixture.awayRank);
  if (home === null || away === null || home <= 0 || away <= 0) return 0;
  // Rank 1 is best. A log ratio prevents large leagues from dominating by raw rank gap.
  return clamp(Math.log(away / home), -3, 3);
}

function ratingSignal(fixture) {
  const home = asFinite(fixture.stats?.ratingHome);
  const away = asFinite(fixture.stats?.ratingAway);
  if (home === null || away === null) return null;
  // Standard Elo log-odds scale: a 400-point difference is a 10:1 expectation.
  return clamp((home - away) * Math.LN10 / 400, -5, 5);
}

function formSignal(fixture) {
  const home = asFinite(fixture.homeForm);
  const away = asFinite(fixture.awayForm);
  if (home === null || away === null) return 0;
  const maxPoints = fixture.sport === "football" ? 15 : 5;
  return clamp((home - away) / maxPoints, -1, 1);
}

function metricDifference(stats, homeKey, awayKey) {
  const home = asFinite(stats?.[homeKey]);
  const away = asFinite(stats?.[awayKey]);
  return home === null || away === null ? 0 : home - away;
}

function hasAnyStats(stats, keys) {
  return keys.some((key) => asFinite(stats?.[key]) !== null || (typeof stats?.[key] === "string" && stats[key].trim()));
}

function inputCoverage(fixture, sourceCount) {
  const rankPresent = asFinite(fixture.homeRank) !== null && asFinite(fixture.awayRank) !== null;
  const formPresent = asFinite(fixture.homeForm) !== null && asFinite(fixture.awayForm) !== null;
  const h2h = fixture.h2h ?? {};
  const h2hPresent = [h2h.home, h2h.draw, h2h.away].some((value) => (asFinite(value) ?? 0) > 0);
  const advancedPresent = Object.values(fixture.stats ?? {}).some((value) => asFinite(value) !== null && value !== "");
  const points = Math.min(2, sourceCount) + Number(rankPresent) + Number(formPresent) + Number(h2hPresent) + Number(advancedPresent);
  const label = points >= 5 ? "Broad input coverage" : points >= 3 ? "Partial input coverage" : "Limited input coverage";
  return { points, outOf: 6, label, rankPresent, formPresent, h2hPresent, advancedPresent };
}

function commonContext(fixture) {
  const stats = fixture.stats ?? {};
  const restHome = asFinite(stats.restHome);
  const restAway = asFinite(stats.restAway);
  const riskHome = asFinite(stats.availabilityHome);
  const riskAway = asFinite(stats.availabilityAway);
  return {
    restSignal: restHome === null || restAway === null ? 0 : clamp((restHome - restAway) / 7, -1, 1),
    availabilityDifference: riskHome === null || riskAway === null ? 0 : clamp(riskHome - riskAway, -5, 5),
    neutralVenue: Boolean(stats.neutralVenue),
  };
}

function footballPrior(fixture) {
  const rank = rankSignal(fixture);
  const form = formSignal(fixture);
  const h2h = h2hSignal(fixture);
  const context = commonContext(fixture);
  const rating = ratingSignal(fixture);
  const stats = fixture.stats ?? {};
  const xgHome = asFinite(stats.homeXgFor);
  const xgAway = asFinite(stats.awayXgFor);
  const xgaHome = asFinite(stats.homeXgAgainst);
  const xgaAway = asFinite(stats.awayXgAgainst);
  let expectedHomeGoals;
  let expectedAwayGoals;
  if ([xgHome, xgAway, xgaHome, xgaAway].every((value) => value !== null)) {
    expectedHomeGoals = clamp((xgHome + xgaAway) / 2 + (context.neutralVenue ? 0 : 0.08) + 0.045 * context.restSignal - 0.045 * context.availabilityDifference + 0.04 * (rating ?? 0), 0.2, 4.5);
    expectedAwayGoals = clamp((xgAway + xgaHome) / 2 - 0.025 * context.restSignal + 0.04 * context.availabilityDifference - 0.025 * (rating ?? 0), 0.2, 4.2);
  } else {
    const rankGap = rating !== null
      ? clamp(rating * 6, -18, 18)
      : asFinite(fixture.homeRank) !== null && asFinite(fixture.awayRank) !== null
        ? clamp(asFinite(fixture.awayRank) - asFinite(fixture.homeRank), -25, 25)
        : 0;
    const formDiff = asFinite(fixture.homeForm) !== null && asFinite(fixture.awayForm) !== null
      ? clamp(asFinite(fixture.homeForm) - asFinite(fixture.awayForm), -15, 15)
      : 0;
    const venueAdvantage = context.neutralVenue ? 0 : 0.13;
    expectedHomeGoals = clamp(1.32 + 0.032 * rankGap + 0.035 * formDiff + venueAdvantage + 0.07 * h2h + 0.045 * context.restSignal - 0.045 * context.availabilityDifference, 0.25, 3.3);
    expectedAwayGoals = clamp(1.12 - 0.032 * rankGap - 0.035 * formDiff - (context.neutralVenue ? 0 : 0.04) - 0.07 * h2h - 0.025 * context.restSignal + 0.04 * context.availabilityDifference, 0.2, 3.0);
  }
  const matrix = scoreDistribution(expectedHomeGoals, expectedAwayGoals);
  const probabilities = normalizeMap({
    home: sumScoreMatrix(matrix, (home, away) => home > away),
    draw: sumScoreMatrix(matrix, (home, away) => home === away),
    away: sumScoreMatrix(matrix, (home, away) => home < away),
  }, FOOTBALL_OUTCOMES);
  const goals = {
    over15: sumScoreMatrix(matrix, (home, away) => home + away >= 2),
    over25: sumScoreMatrix(matrix, (home, away) => home + away >= 3),
    under35: sumScoreMatrix(matrix, (home, away) => home + away <= 3),
    bttsYes: sumScoreMatrix(matrix, (home, away) => home > 0 && away > 0),
  };
  return { probabilities, goals, expectedGoals: { home: expectedHomeGoals, away: expectedAwayGoals }, features: { rank, rating, form, h2h, ...context } };
}

function bestOfProbability(unitWinProbability, bestOf) {
  const format = asFinite(bestOf);
  if (format === null || format <= 1) return unitWinProbability;
  const target = Math.ceil(clamp(Math.round(format), 1, 101) / 2);
  const states = Array.from({ length: target }, () => Array(target).fill(0));
  states[0][0] = 1;
  let matchWin = 0;
  for (let played = 0; played <= 2 * target - 2; played += 1) {
    for (let wins = 0; wins < target; wins += 1) {
      const losses = played - wins;
      if (losses < 0 || losses >= target) continue;
      const mass = states[wins][losses];
      if (!mass) continue;
      if (wins + 1 === target) matchWin += mass * unitWinProbability;
      else states[wins + 1][losses] += mass * unitWinProbability;
      if (losses + 1 < target) states[wins][losses + 1] += mass * (1 - unitWinProbability);
    }
  }
  return clamp(matchWin, 0, 1);
}

function sportSpecificLogit(sport, stats) {
  switch (sport) {
    case "basketball": {
      const offense = metricDifference(stats, "homeOffRating", "awayOffRating");
      // Defensive rating here is points allowed: a higher opponent figure favors the home side.
      const defense = metricDifference(stats, "awayDefRating", "homeDefRating");
      return 0.016 * clamp(offense + defense, -30, 30);
    }
    case "tennis": {
      const serve = metricDifference(stats, "homeServePct", "awayServePct");
      const returning = metricDifference(stats, "homeReturnPct", "awayReturnPct");
      const surface = metricDifference(stats, "homeSurfaceWinPct", "awaySurfaceWinPct");
      return 0.018 * serve + 0.018 * returning + 0.008 * surface;
    }
    case "snooker": {
      const frame = metricDifference(stats, "homeFrameWinPct", "awayFrameWinPct");
      const breakAverage = metricDifference(stats, "homeBreakAverage", "awayBreakAverage");
      return 0.026 * frame + 0.012 * breakAverage;
    }
    case "table-tennis": {
      const set = metricDifference(stats, "homeSetWinPct", "awaySetWinPct");
      const point = metricDifference(stats, "homePointWinPct", "awayPointWinPct");
      return 0.023 * set + 0.016 * point;
    }
    case "darts": {
      const average = metricDifference(stats, "homeThreeDartAverage", "awayThreeDartAverage");
      const checkout = metricDifference(stats, "homeCheckoutPct", "awayCheckoutPct");
      const maximums = metricDifference(stats, "home180PerLeg", "away180PerLeg");
      return 0.07 * average + 0.018 * checkout + 0.6 * maximums;
    }
    default:
      return 0;
  }
}

function sportPrior(fixture) {
  if (fixture.sport === "football" || !SPORT_BY_ID[fixture.sport]) return footballPrior(fixture);
  const weights = SPORT_WEIGHTS[fixture.sport] ?? SPORT_WEIGHTS.basketball;
  const stats = fixture.stats ?? {};
  const context = commonContext(fixture);
  const rating = ratingSignal(fixture);
  const strength = rating === null ? weights.rank * rankSignal(fixture) : rating;
  const logit = strength
    + weights.form * formSignal(fixture)
    + weights.h2h * h2hSignal(fixture)
    + (context.neutralVenue ? 0 : weights.venue)
    + 0.09 * context.restSignal
    - 0.15 * context.availabilityDifference
    + sportSpecificLogit(fixture.sport, stats);
  const unitProbability = 1 / (1 + Math.exp(-clamp(logit, -7, 7)));
  const formatKey = { tennis: "bestOf", snooker: "bestOfFrames", "table-tennis": "bestOfSets", darts: "bestOfLegs" }[fixture.sport];
  const bestOf = formatKey ? asFinite(stats[formatKey]) : null;
  const home = bestOfProbability(unitProbability, bestOf);
  return {
    probabilities: { home, away: 1 - home },
    goals: null,
    expectedGoals: null,
    features: { rank: rankSignal(fixture), rating, form: formSignal(fixture), h2h: h2hSignal(fixture), sportLogit: logit, unitProbability, bestOf, ...context },
  };
}

function mixProbabilities(market, prior, outcomes, marketWeight) {
  const mixed = Object.fromEntries(outcomes.map((key) => [
    key,
    marketWeight * market[key] + (1 - marketWeight) * prior[key],
  ]));
  return normalizeMap(mixed, outcomes);
}

/**
 * Market-first, sport-aware starter estimates. Fixed weights and stat coefficients are
 * prototype heuristics, not fitted or calibrated model parameters.
 */
export function analyzeFixture(fixture) {
  if (!fixture || typeof fixture !== "object") throw new TypeError("A fixture object is required.");
  const sport = SPORT_BY_ID[fixture.sport] ? fixture.sport : "football";
  const normalizedFixture = { ...fixture, sport, stats: fixture.stats ?? {} };
  const market = getMarketConsensus(normalizedFixture);
  const prior = sportPrior(normalizedFixture);
  const outcomes = outcomesFor(sport);
  const marketWeight = market.sources.length ? (market.sources.length > 1 ? 0.6 : 0.5) : 0;
  const probabilities = market.probabilities
    ? mixProbabilities(market.probabilities, prior.probabilities, outcomes, marketWeight)
    : prior.probabilities;
  const fairOdds = Object.fromEntries(outcomes.map((key) => [key, probabilities[key] > 0 ? 1 / probabilities[key] : null]));
  const bestPrices = {};
  for (const outcome of outcomes) {
    bestPrices[outcome] = market.sources
      .map((source) => ({ source: source.key, sourceName: source.name, odds: Number(source.odds[outcome]) }))
      .sort((a, b) => b.odds - a.odds)[0] ?? null;
  }
  return {
    sport,
    outcomes,
    probabilities,
    statsProbabilities: prior.probabilities,
    marketProbabilities: market.probabilities,
    sourceDetails: market.sources,
    marketWeight,
    expectedGoals: prior.expectedGoals,
    goals: prior.goals,
    fairOdds,
    bestPrices,
    coverage: inputCoverage(normalizedFixture, market.sources.length),
    features: prior.features,
  };
}

export function getSelections(fixture, result = analyzeFixture(fixture)) {
  const sport = result.sport;
  const outcomes = result.outcomes;
  const homeSide = sport === "tennis" || sport === "snooker" || sport === "table-tennis" || sport === "darts" ? "Player 1" : "Home";
  const awaySide = homeSide === "Home" ? "Away" : "Player 2";
  const choices = sport === "football"
    ? [
        { key: "home", code: "1", label: `${fixture.home} win`, type: "1X2" },
        { key: "draw", code: "X", label: "Draw", type: "1X2" },
        { key: "away", code: "2", label: `${fixture.away} win`, type: "1X2" },
        { key: "home_draw", code: "1X", label: "Home or draw", type: "Double chance", probability: result.probabilities.home + result.probabilities.draw },
        { key: "draw_away", code: "X2", label: "Draw or away", type: "Double chance", probability: result.probabilities.draw + result.probabilities.away },
        { key: "home_away", code: "12", label: "Either team to win", type: "Double chance", probability: result.probabilities.home + result.probabilities.away },
        { key: "over15", code: "O1.5", label: "Over 1.5 total goals", type: "Goals market", probability: result.goals.over15 },
        { key: "over25", code: "O2.5", label: "Over 2.5 total goals", type: "Goals market", probability: result.goals.over25 },
        { key: "under35", code: "U3.5", label: "Under 3.5 total goals", type: "Goals market", probability: result.goals.under35 },
        { key: "btts_yes", code: "BTTS+", label: "Both teams to score · Yes", type: "Goals market", probability: result.goals.bttsYes },
        { key: "btts_no", code: "BTTS−", label: "Both teams to score · No", type: "Goals market", probability: 1 - result.goals.bttsYes },
      ]
    : [
        { key: "home", code: "1", label: `${fixture.home} win`, type: `${homeSide} wins` },
        { key: "away", code: "2", label: `${fixture.away} win`, type: `${awaySide} wins` },
      ];
  return choices.map((choice) => {
    const probability = choice.probability ?? result.probabilities[choice.key];
    const marketImplied = outcomes.includes(choice.key) ? result.marketProbabilities?.[choice.key] ?? null : null;
    return {
      ...choice,
      probability,
      fixture,
      marketImplied,
      fairOdds: probability > 0 ? 1 / probability : null,
      bestPrice: outcomes.includes(choice.key) ? result.bestPrices[choice.key] : null,
      edge: marketImplied === null ? null : probability - marketImplied,
    };
  });
}

export function getRankedSelections(fixtures, sportFilter = "all") {
  return fixtures
    .filter((fixture) => sportFilter === "all" || fixture.sport === sportFilter)
    .flatMap((fixture) => getSelections(fixture))
    .sort((a, b) => b.probability - a.probability || a.fixture.home.localeCompare(b.fixture.home));
}

export function formatPercent(probability) {
  const percent = Math.round(Number(probability) * 100);
  return `${clamp(Number.isFinite(percent) ? percent : 1, 1, 99)}%`;
}

export function formatOdds(odds) {
  return Number.isFinite(Number(odds)) && Number(odds) > 1 ? Number(odds).toFixed(2) : "—";
}

export function sourceLabel(key, name = "", sample = false) {
  if (key === "sportybet") return sample ? "SportyBet sample" : "SportyBet (manual)";
  if (key === "football") return sample ? "football.com sample" : "football.com (manual)";
  if (key === "oddsApi") return name ? `${name} · The Odds API` : "The Odds API";
  return key;
}

export function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `fixture-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function parseOptionalNumber(value) {
  return asFinite(value);
}
