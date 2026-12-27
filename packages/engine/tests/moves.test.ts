import { test, expect } from "vitest";
import fc from "fast-check";
import {
  type Cards,
  type Match,
  apply,
  cardError,
  classify,
  deal,
  legalActions,
  legalPlays,
  restore,
  serialize,
  startMatch,
  counts,
  advanceDeal,
} from "../src/index.ts";
import { seeded } from "../tools/seed.ts";
import { arranged, players, play, start, step, sweep } from "./fixtures.ts";
import { referencePlays } from "./reference.ts";

const tableExamples: Cards[] = [
  [17],
  [16, 17],
  [12, 13, 14],
  [8, 9, 10, 11],
  [0, 4, 8, 13, 16],
  [8, 9, 10, 12, 13],
  [1, 5, 9, 13, 17],
];
function compare(hand: Cards, top: Cards | null, opening = false) {
  const combo = top && classify(top);
  const actual = legalPlays(hand, combo, opening)
    .map((ids) => ids.join(","))
    .sort();
  expect(actual).toEqual(referencePlays(hand, top, opening));
}

test("4, 8, 9, K, 2 of clubs is neither a play nor a bot option", () => {
  const clubs = [3, 19, 23, 39, 47];
  expect(classify(clubs)).toBeNull();
  expect(legalPlays(clubs, null, false)).not.toContainEqual(clubs);
  const suited = [3, 7, 11, 15, 19];
  expect(legalPlays(suited, classify([0, 1, 2, 4, 5]), false)).toEqual([suited]);
  expect(legalPlays(suited, classify([0, 4, 8, 12, 16]), false)).toEqual([suited]);
});

test("structured hands cover full houses, intersecting runs and straight flushes without duplicates", () => {
  for (const hand of [
    [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 1, 2, 3, 5],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 16, 17, 44, 45],
    [1, 5, 9, 13, 17, 21, 25, 26, 27, 28, 29, 30, 32, 33, 36, 41],
  ]) {
    compare(hand, null);
    compare(hand, null, true);
    for (const top of tableExamples) compare(hand, top);
  }
  for (const bad of [[48], [1, 1], Array.from({ length: 17 }, (_, i) => i)])
    expect(() => legalPlays(bad, null, false)).toThrow();
});

test("independent brute force agrees on random hands, openings and all response categories", () => {
  fc.assert(
    fc.property(
      fc.uniqueArray(fc.integer({ min: 0, max: 47 }), { maxLength: 16 }),
      fc.constantFrom(null, ...tableExamples),
      (hand, top) => {
        compare(hand, top);
        compare(hand, null);
        compare([0, ...hand.filter((c) => c !== 0).slice(0, 15)], null, true);
      },
    ),
    { numRuns: 250, seed: 15347 },
  );
}, 30000);

test("only a live actor has actions, and the generator never forgets an optional pass", () => {
  const s = start(arranged([0], [4]));
  expect(legalActions(s, 1)).toEqual([]);
  expect(legalActions(s, 0).every((a) => a.type === "play" && a.cardIds.includes(0))).toBe(true);
  const after = step(s, play(0));
  expect(legalActions(after, 1)).toContainEqual({ type: "pass" });
  expect(legalActions(after, 1)).toContainEqual(play(4));
  expect(legalActions(sweep(start()), 0)).toEqual([]);
});

test("random legal transitions conserve the deck, survive restoration and never mutate prior states", () => {
  fc.assert(
    fc.property(fc.integer(), (seed) => {
      const rng = seeded(seed);
      let s: Match = startMatch(players, 0, deal(rng));
      for (let i = 0; i < 60; i++) {
        if (s.phase === "betweenDeals") s = advanceDeal(s, deal(rng));
        const saved = structuredClone(s);
        if (s.turn === null) throw Error("Unexpected end");
        const actions = legalActions(s, s.turn);
        const action = actions[rng(actions.length)];
        if (!action) throw Error("No legal action");
        const result = apply(s, s.turn, action);
        if (!result.ok) throw Error(result.error);
        const expected = [...counts(s.hands)];
        if (action.type === "play")
          expected[s.turn] = (expected[s.turn] ?? 0) - action.cardIds.length;
        expect(counts(result.value.hands)).toEqual(expected);
        expect(s).toEqual(saved);
        s = result.value;
        const ids = [
          ...s.hands.flat(),
          ...s.actions.flatMap((a) => (a.type === "play" ? a.cardIds : [])),
        ];
        expect(ids.length).toBe(48);
        expect(cardError(ids)).toBeNull();
        if (i % 15 === 0) expect(restore(serialize(s))).toEqual(s);
      }
    }),
    { numRuns: 30, seed: 84231 },
  );
}, 30000);
