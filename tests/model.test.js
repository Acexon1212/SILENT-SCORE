import test from "node:test";
import assert from "node:assert/strict";
import { DEMO_FIXTURES, SPORTS } from "../src/data.js";
import { evaluateForecasts, normalizeOutcome } from "../src/backtest.js";
import {
  analyzeFixture,
  formatPercent,
  getRankedSelections,
  getSelections,
  normalizeThreeWayOdds,
  normalizeTwoWayOdds,
} from "../src/model.js";

const sum = (values) => Object.values(values).reduce((total, value) => total + value, 0);

test("normalizes a complete decimal football 1X2 market after removing overround", () => {
  const result = normalizeThreeWayOdds({ home: 2.1, draw: 3.3, away: 3.6 });
  assert.ok(result);
  assert.ok(result.overround > 1);
  assert.ok(Math.abs(sum(result.probabilities) - 1) < 1e-12);
  assert.ok(result.probabilities.home > result.probabilities.draw);
});

test("normalizes two-way prices and rejects incomplete or invalid sets", () => {
  const result = normalizeTwoWayOdds({ home: 1.8, away: 2.2 });
  assert.ok(result);
  assert.ok(Math.abs(sum(result.probabilities) - 1) < 1e-12);
  assert.equal(normalizeTwoWayOdds({ home: 1.8 }), null);
  assert.equal(normalizeTwoWayOdds({ home: 1, away: 2.2 }), null);
  assert.equal(normalizeThreeWayOdds({ home: 2, draw: 3 }), null);
  assert.equal(normalizeThreeWayOdds({ home: 1, draw: 3, away: 4 }), null);
});

test("all six synthetic sport profiles produce bounded normalized predictions", () => {
  assert.equal(SPORTS.length, 6);
  for (const fixture of DEMO_FIXTURES) {
    const result = analyzeFixture(fixture);
    assert.ok(Math.abs(sum(result.probabilities) - 1) < 1e-10, fixture.sport);
    assert.equal(result.outcomes.length, fixture.sport === "football" ? 3 : 2);
    for (const probability of Object.values(result.probabilities)) assert.ok(probability > 0 && probability < 1);
    assert.equal(result.sourceDetails.length, 2);
    if (fixture.sport === "football") {
      assert.ok(result.expectedGoals.home > 0);
      assert.ok(result.expectedGoals.away > 0);
      assert.ok(result.goals.over15 > result.goals.over25);
    }
  }
});

test("sport-specific performance data affects the tennis prior", () => {
  const base = {
    sport: "tennis", home: "Player A", away: "Player B", homeRank: 10, awayRank: 10,
    homeForm: 2, awayForm: 2, h2h: { home: 1, draw: 0, away: 1 }, bookmakers: {},
    stats: { neutralVenue: true },
  };
  const neutral = analyzeFixture(base);
  const serveEdge = analyzeFixture({ ...base, stats: { neutralVenue: true, homeServePct: 72, awayServePct: 55, homeReturnPct: 42, awayReturnPct: 35 } });
  assert.ok(serveEdge.probabilities.home > neutral.probabilities.home);
});

test("Elo power ratings and best-of format change match estimates", () => {
  const base = {
    sport: "tennis", home: "Player A", away: "Player B", homeRank: 10, awayRank: 10, homeForm: 2, awayForm: 2,
    h2h: { home: 1, draw: 0, away: 1 }, bookmakers: {},
    stats: { ratingHome: 1550, ratingAway: 1500, neutralVenue: true, bestOf: 3 },
  };
  const bestOfThree = analyzeFixture(base);
  const bestOfFive = analyzeFixture({ ...base, stats: { ...base.stats, bestOf: 5 } });
  assert.ok(bestOfFive.probabilities.home > bestOfThree.probabilities.home);
});

test("rest and availability are small, directional manual adjustments", () => {
  const base = {
    sport: "basketball", home: "A", away: "B", homeRank: 6, awayRank: 6, homeForm: 3, awayForm: 3,
    h2h: { home: 1, draw: 0, away: 1 }, bookmakers: {}, stats: { neutralVenue: true },
  };
  const neutral = analyzeFixture(base);
  const restAdvantage = analyzeFixture({ ...base, stats: { restHome: 7, restAway: 1, availabilityHome: 0, availabilityAway: 2, neutralVenue: true } });
  assert.ok(restAdvantage.probabilities.home > neutral.probabilities.home);
});

test("offline 1X2 and two-way fixtures never report an unsupported market edge", () => {
  for (const sport of ["football", "darts"]) {
    const result = analyzeFixture({
      sport, home: "Sample Side 1", away: "Sample Side 2", homeRank: null, awayRank: null,
      homeForm: null, awayForm: null, h2h: { home: 0, draw: 0, away: 0 }, stats: {},
      bookmakers: { sportybet: null, football: null },
    });
    assert.equal(result.sourceDetails.length, 0);
    assert.equal(result.marketProbabilities, null);
    assert.equal(result.marketWeight, 0);
    assert.ok(Math.abs(sum(result.probabilities) - 1) < 1e-10);
    const picks = getSelections({ sport, home: "Sample Side 1", away: "Sample Side 2", bookmakers: {} }, result);
    assert.ok(picks.every((pick) => pick.edge === null));
  }
});

test("ranked cross-sport options are ordered and no displayed probability reaches 100%", () => {
  const selections = getRankedSelections(DEMO_FIXTURES);
  assert.ok(selections.length > 0);
  for (let index = 1; index < selections.length; index += 1) assert.ok(selections[index - 1].probability >= selections[index].probability);
  assert.ok(selections.every((selection) => selection.probability > 0 && selection.probability < 1));
  assert.equal(formatPercent(1), "99%");
  assert.equal(formatPercent(0), "1%");
});

test("backtest scores model and market baselines separately by sport", () => {
  const football = DEMO_FIXTURES.find((fixture) => fixture.sport === "football");
  const basketball = DEMO_FIXTURES.find((fixture) => fixture.sport === "basketball");
  const report = evaluateForecasts([
    { fixture: football, actualOutcome: "home" },
    { fixture: basketball, actualOutcome: "away" },
    { fixture: basketball, actualOutcome: "draw" },
  ]);
  assert.equal(report.count, 2);
  assert.equal(report.rejected.length, 1);
  assert.equal(report.marketCount, 2);
  assert.ok(report.model.brier >= 0 && report.model.brier <= 2);
  assert.ok(report.bySport.football);
  assert.ok(report.bySport.basketball);
  assert.equal(report.calibration.reduce((total, bin) => total + bin.count, 0), 2);
});

test("result parser accepts common home/draw/away aliases and rejects cross-sport draws", () => {
  assert.equal(normalizeOutcome("1", "football"), "home");
  assert.equal(normalizeOutcome("X", "football"), "draw");
  assert.equal(normalizeOutcome("player 2", "tennis"), "away");
  assert.equal(normalizeOutcome("draw", "darts"), null);
});
