import { test, expect } from "vitest";
import { classify, deck, type Kind } from "../src/index.ts";
import { subsets, referenceShape } from "./reference.ts";

test("every size 1–5 subset agrees with the independent classifier", () => {
  const counts: Record<Kind, number> = {
    single: 0,
    pair: 0,
    triple: 0,
    poker: 0,
    kenta: 0,
    full: 0,
    flush: 0,
  };
  let five = 0,
    invalidFive = 0;
  for (let size = 1; size <= 5; size++)
    for (const ids of subsets(deck(), size)) {
      const actual = classify(ids);
      const shape = actual?.kind ?? "invalid";
      const expected = referenceShape(ids);
      if (actual?.kind !== expected?.kind || actual?.strength !== expected?.strength)
        throw new Error(`Disagreement for ${ids}`);
      if (size === 5) five++;
      if (shape !== "invalid") counts[shape]++;
      else if (size === 5) invalidFive++;
    }
  expect(counts).toEqual({
    single: 48,
    pair: 72,
    triple: 48,
    poker: 12,
    kenta: 7140,
    full: 3168,
    flush: 3168,
  });
  expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(13656);
  expect(five).toBe(1712304);
  expect(invalidFive).toBe(1698828);
  console.log({ counts, five, invalidFive });
}, 120000);
