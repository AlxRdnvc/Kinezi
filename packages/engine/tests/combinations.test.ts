import { expect, test } from "vitest";
import { beats, classify, deck, type Cards } from "../src/index.ts";
import { subsets } from "./reference.ts";

function combo(ids: Cards) {
  const result = classify(ids);
  if (!result) throw new Error(`Expected valid shape ${ids}`);
  return result;
}
test("all singles and pairs compare by rank then highest suit", () => {
  for (const size of [1, 2]) {
    const all = [...subsets(deck(), size)].filter(
      (ids) => new Set(ids.map((id) => id >> 2)).size === 1,
    );
    for (const a of all)
      for (const b of all) expect(beats(combo(a), combo(b))).toBe(Math.max(...a) > Math.max(...b));
  }
});

test("rejects invalid IDs, kickers, two pairs, broken runs, twos and wraps in mixed runs", () => {
  for (const ids of [
    [],
    [48],
    [-1],
    [0, 0],
    [1, 2, 2],
    [1, 4],
    [0, 1, 4],
    [1, 2, 3, 4],
    [0, 1, 4, 5],
    [0, 1, 4, 5, 8],
    [0, 1, 2, 3, 4],
    [0, 4, 8, 13],
    [0, 4, 8, 13, 16, 21],
    [0, 5, 8, 12, 20],
    [28, 32, 36, 40, 45],
    [36, 40, 44, 0, 5],
    [4, 5, 8, 12, 16],
  ])
    expect(classify(ids)).toBeNull();
});

test("canonical classification respects the full hierarchy and ignores order", () => {
  const groups = [
    [[0], [3], [4], [43], [44], [47]],
    [
      [1, 2],
      [0, 3],
      [4, 5],
    ],
    [
      [0, 2, 3],
      [4, 5, 6],
    ],
    [
      [0, 1, 2, 3],
      [44, 45, 46, 47],
    ],
    [
      [0, 5, 8, 12, 16],
      [1, 4, 9, 13, 19],
      [4, 8, 12, 17, 20],
      [24, 28, 32, 37, 43],
      [0, 1, 2, 44, 45],
      [0, 1, 4, 5, 6],
      [40, 41, 42, 36, 37],
      [0, 1, 44, 45, 46],
      [0, 4, 8, 12, 16],
      [1, 5, 9, 13, 17],
      [24, 28, 32, 36, 40],
      [3, 7, 15, 19, 43],
      [28, 32, 36, 40, 44],
    ],
  ];
  for (const group of groups)
    for (const [i, a] of group.entries()) {
      const reverse = [...a].reverse();
      expect(combo(reverse)).toEqual(combo(a));
      expect(reverse).toEqual([...a].reverse());
      for (const [j, b] of group.entries()) expect(beats(combo(a), combo(b))).toBe(i > j);
      for (const other of groups)
        if (other !== group) for (const b of other) expect(beats(combo(a), combo(b))).toBe(false);
    }
  for (const [a, b] of [
    [
      [0, 1, 2],
      [1, 2, 3],
    ],
    [
      [0, 1, 2, 4, 5],
      [1, 2, 3, 44, 45],
    ],
    [
      [0, 4, 8, 12, 40],
      [16, 20, 24, 28, 40],
    ],
  ] as const) {
    expect(beats(combo(a), combo(b))).toBe(false);
    expect(beats(combo(b), combo(a))).toBe(false);
  }
});
