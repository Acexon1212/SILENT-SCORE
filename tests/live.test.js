import test from "node:test";
import assert from "node:assert/strict";
import { estimateTheOddsCredits, normalizeTheOddsCatalog, normalizeTheOddsEvents } from "../src/live.js";

const catalogFixture = [
  { key: "soccer_england_epl", group: "Soccer", title: "English Premier League", active: true },
  { key: "basketball_nba", group: "Basketball", title: "NBA", active: true },
  { key: "tennis_atp_french_open", group: "Tennis", title: "ATP French Open", active: true },
  { key: "soccer_epl_championship_winner", group: "Soccer", title: "Premier League outright", active: true },
  { key: "soccer_inactive", group: "Soccer", title: "Inactive league", active: false },
  { key: "snooker_world", group: "Snooker", title: "Snooker World Championship", active: true },
];

test("normalizes only active match competitions in the approved three sport groups", () => {
  const catalog = normalizeTheOddsCatalog(catalogFixture);
  assert.deepEqual(catalog.map(({ key, sport }) => [key, sport]), [
    ["soccer_england_epl", "football"],
    ["basketball_nba", "basketball"],
    ["tennis_atp_french_open", "tennis"],
  ]);
  assert.equal(estimateTheOddsCredits(catalogFixture), 3);
  assert.equal(estimateTheOddsCredits(catalogFixture, ["tennis"]), 1);
  assert.deepEqual(normalizeTheOddsCatalog(null), []);
});

test("maps provider events to explicitly live fixtures with complete h2h bookmaker prices", () => {
  const events = [
    {
      id: "soccer-event-1",
      sport_key: "soccer_england_epl",
      sport_title: "Soccer - Premier League",
      home_team: "North FC",
      away_team: "South FC",
      commence_time: "2027-01-02T17:30:00Z",
      bookmakers: [
        {
          key: "examplebook",
          title: "Example Bookmaker",
          markets: [{ key: "h2h", outcomes: [
            { name: "North FC", price: 2.1 },
            { name: "Draw", price: 3.4 },
            { name: "South FC", price: 3.8 },
          ] }],
        },
        {
          key: "incompletebook",
          title: "Incomplete Bookmaker",
          markets: [{ key: "h2h", outcomes: [{ name: "North FC", price: 1.7 }] }],
        },
      ],
    },
    {
      id: "basketball-event-1",
      sport_key: "basketball_nba",
      home_team: "Metro Hoops",
      away_team: "Coast Hoops",
      commence_time: "2027-01-03T01:00:00Z",
      bookmakers: [{ key: "courtbook", title: "Court Book", markets: [{ key: "h2h", outcomes: [
        { name: "Metro Hoops", price: 1.8 }, { name: "Coast Hoops", price: 2.15 },
      ] }] }],
    },
    {
      id: "tennis-event-1",
      sport_key: "tennis_atp_french_open",
      home_team: "Player One",
      away_team: "Player Two",
      commence_time: "2027-01-04T10:00:00Z",
      bookmakers: [],
    },
  ];
  const fixtures = normalizeTheOddsEvents(events, catalogFixture);
  assert.equal(fixtures.length, 3);
  assert.equal(fixtures[0].id, "odds-api:soccer-event-1");
  assert.equal(fixtures[0].sport, "football");
  assert.equal(fixtures[0].isLiveData, true);
  assert.equal(fixtures[0].isDemo, false);
  assert.equal(fixtures[0].bookmakers.oddsApi["Example Bookmaker"].draw, 3.4);
  assert.equal(fixtures[0].bookmakers.oddsApi["Incomplete Bookmaker"], undefined);
  assert.equal(fixtures[1].sport, "basketball");
  assert.deepEqual(fixtures[1].bookmakers.oddsApi["Court Book"], { home: 1.8, away: 2.15 });
  assert.equal(fixtures[2].sport, "tennis");
  assert.deepEqual(fixtures[2].bookmakers.oddsApi, {});
  assert.equal(fixtures[2].homeRank, null);
});

test("does not map unknown sports, missing competitors, bad prices or malformed payloads", () => {
  const events = [
    { id: "unsupported", sport_key: "snooker_world", home_team: "A", away_team: "B" },
    { id: "missing-team", sport_key: "soccer_england_epl", home_team: "A" },
    { id: "bad-odds", sport_key: "basketball_nba", home_team: "A", away_team: "B", bookmakers: [{ title: "Bad Book", markets: [{ key: "h2h", outcomes: [{ name: "A", price: "bad" }, { name: "B", price: 1 }] }] }] },
  ];
  const normalized = normalizeTheOddsEvents(events, catalogFixture);
  assert.equal(normalized.length, 1);
  assert.deepEqual(normalized[0].bookmakers.oddsApi, {});
  assert.deepEqual(normalizeTheOddsEvents({}, catalogFixture), []);
});
