import { expect, test } from "vitest";
import { simulate } from "../tools/simulation.ts";

test("a fixed seed reproduces the same match series", () => {
  const report = simulate(8, 12345);
  expect(simulate(8, 12345)).toEqual(report);
  expect(report.deals).toBe(72);
  expect(report.longestDeal).toBeLessThanOrEqual(136);
  expect(simulate(8, 12346).moves).not.toBe(report.moves);
  for (const [matches, seed] of [
    [0, 0],
    [1.5, 2],
    [1, 2 ** 32],
    [1, -1],
  ] as const) {
    expect(() => simulate(matches, seed)).toThrow(RangeError);
  }
});
