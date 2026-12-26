import { test, expect } from "vitest";
import { abandon, advanceDeal, restore, serialize } from "../src/index.ts";
import { arranged, pass, play, start, step, sweep } from "./fixtures.ts";

test("snapshots round-trip every phase, including a pending pass and the last deal", () => {
  const open = start();
  const next = step(open, play(0));
  const pending = step(next, pass);
  const end = sweep(open);
  let finished = end;
  for (let n = 2; n <= 9; n++) finished = sweep(advanceDeal(finished, arranged()));
  for (const s of [
    open,
    next,
    pending,
    step(pending, pass),
    abandon(pending),
    end,
    abandon(end),
    advanceDeal(end, arranged()),
    finished,
  ]) {
    expect(restore(serialize(s))).toEqual(s);
  }
});

test("invalid snapshots never yield a partial match", () => {
  const valid = JSON.parse(serialize(start()));
  for (const bad of [
    "",
    "null",
    "false",
    "{}",
    ...[
      { schema: 0 },
      { unknown: true },
      { previous: null },
      { previous: new Array(9).fill([0, 1, 2]) },
      { previous: [null] },
      { previous: [[0, 1]] },
      { previous: [[0, 0, 1]] },
      { previous: [[1, 1, 1]] },
      { previous: [[0, 17, 1]] },
      { previous: [[0, 2.5, 2]] },
      { previous: [[0, -1, 2]] },
      { players: ["a", "a", "b"] },
      { firstDealer: 4 },
      { initial: [] },
      { actions: null },
      { actions: new Array(137).fill(pass) },
      { actions: [play(2)] },
      { actions: [pass] },
      { phase: "respond" },
      { phase: "finished" },
      { actions: [...sweep(start()).actions, pass] },
    ].map((update) => JSON.stringify({ ...valid, ...update })),
  ])
    expect(restore(bad)).toBeNull();
});
