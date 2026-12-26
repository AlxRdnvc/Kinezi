import { test, expect } from "vitest";
import { deal, deck, compareCards } from "../src/index.ts";
import { seeded } from "../tools/seed.ts";

test("1,000 seeded deals reproduce all 48 cards exactly once and vary the starter", () => {
  const starters = new Set<number>();
  for (let seed = 0; seed < 1000; seed++) {
    const hands = deal(seeded(seed));
    expect(hands).toEqual(deal(seeded(seed)));
    expect(hands.map((h) => h.length)).toEqual([16, 16, 16]);
    expect(hands.flat().sort(compareCards)).toEqual(deck());
    starters.add(hands.findIndex((h) => h.includes(0)));
  }
  expect(starters.size).toBe(3);
});

test("Fisher-Yates requests shrinking bounds and accepts both endpoints", () => {
  const bounds: number[] = [];
  expect(
    deal((n) => {
      bounds.push(n);
      return n - 1;
    }).flat(),
  ).toEqual(deck());
  expect(bounds).toEqual(Array.from({ length: 47 }, (_, i) => 48 - i));
  expect(deal(() => 0).flat()).toEqual([...deck().slice(1), 0]);
  for (const bad of [-1, 48, 1.2, NaN])
    expect(() => deal(() => bad)).toThrow("INVALID_RANDOM_INDEX");
});
