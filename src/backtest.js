import { analyzeFixture } from "./model.js";

const EPSILON = 1e-15;

export function normalizeOutcome(value, sport) {
  const outcome = String(value ?? "").trim().toLowerCase();
  if (["1", "home", "h", "player 1", "player1", "side 1", "side1", "p1", "home win"].includes(outcome)) return "home";
  if (["x", "d", "draw", "tie"].includes(outcome) && sport === "football") return "draw";
  if (["2", "away", "a", "player 2", "player2", "side 2", "side2", "p2", "away win"].includes(outcome)) return "away";
  return null;
}

function score(probabilities, actual, outcomes) {
  const brier = outcomes.reduce((sum, key) => sum + (probabilities[key] - Number(key === actual)) ** 2, 0);
  const logLoss = -Math.log(Math.max(EPSILON, probabilities[actual]));
  const topPick = outcomes.reduce((best, key) => probabilities[key] > probabilities[best] ? key : best, outcomes[0]);
  return { brier, logLoss, correct: topPick === actual, predicted: topPick, topProbability: probabilities[topPick] };
}

function summarize(items, key) {
  if (!items.length) return null;
  return {
    count: items.length,
    brier: items.reduce((sum, item) => sum + item[key].brier, 0) / items.length,
    logLoss: items.reduce((sum, item) => sum + item[key].logLoss, 0) / items.length,
    accuracy: items.reduce((sum, item) => sum + Number(item[key].correct), 0) / items.length,
  };
}

/** Evaluate imported historical rows; callers must supply pre-event features only. */
export function evaluateForecasts(rows) {
  const evaluated = [];
  const rejected = [];
  for (const row of rows) {
    const fixture = row.fixture ?? row;
    const actual = normalizeOutcome(row.actualOutcome, fixture.sport);
    const result = analyzeFixture(fixture);
    if (!actual || !result.outcomes.includes(actual)) {
      rejected.push({ fixture, actualOutcome: row.actualOutcome, reason: "Outcome does not match this sport's result format." });
      continue;
    }
    const modelScore = score(result.probabilities, actual, result.outcomes);
    const marketScore = result.marketProbabilities
      ? score(result.marketProbabilities, actual, result.outcomes)
      : null;
    evaluated.push({ fixture, actual, result, model: modelScore, market: marketScore });
  }
  const bySport = {};
  for (const row of evaluated) {
    (bySport[row.fixture.sport] ??= []).push(row);
  }
  const bins = Array.from({ length: 5 }, (_, index) => ({
    min: index * 0.2,
    max: (index + 1) * 0.2,
    count: 0,
    predictedTotal: 0,
    observedTotal: 0,
  }));
  for (const row of evaluated) {
    const binIndex = Math.min(4, Math.floor(row.model.topProbability * 5));
    const bin = bins[binIndex];
    bin.count += 1;
    bin.predictedTotal += row.model.topProbability;
    bin.observedTotal += Number(row.model.correct);
  }
  return {
    count: evaluated.length,
    rejected,
    model: summarize(evaluated, "model"),
    market: summarize(evaluated.filter((row) => row.market), "market"),
    marketCount: evaluated.filter((row) => row.market).length,
    bySport: Object.fromEntries(Object.entries(bySport).map(([sport, items]) => [sport, {
      model: summarize(items, "model"),
      market: summarize(items.filter((row) => row.market), "market"),
      marketCount: items.filter((row) => row.market).length,
    }])),
    calibration: bins.map((bin) => ({
      ...bin,
      averagePredicted: bin.count ? bin.predictedTotal / bin.count : null,
      observedHitRate: bin.count ? bin.observedTotal / bin.count : null,
    })),
    rows: evaluated,
  };
}
