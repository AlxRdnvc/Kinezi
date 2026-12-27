import { test, expect } from "vitest";
import { type Action, apply, mustInclude4H, preview } from "../src/index.ts";
import { arranged, pass, play, start, step } from "./fixtures.ts";

test("4 hearts holder opens in every valid shape, even as the full house pair", () => {
  for (const ids of [
    [0],
    [0, 2],
    [0, 2, 3],
    [0, 1, 2, 3],
    [0, 4, 9, 12, 16],
    [0, 2, 3, 4, 5],
    [0, 2, 4, 5, 6],
    [0, 4, 8, 12, 16],
  ]) {
    const s = start(arranged([], [], ids));
    expect(s.turn).toBe(2);
    expect(mustInclude4H(s)).toBe(true);
    const next = step(s, play(...ids));
    expect(mustInclude4H(next)).toBe(false);
    expect(next.turn).toBe(0);
    expect(next.hands[2]).toHaveLength(16 - ids.length);
  }
});

test("reject a broken suited opening and a broken suited response", () => {
  const broken = [0, 4, 8, 12, 44];
  const clubs = [3, 19, 23, 39, 47];
  const error = { ok: false, error: "INVALID_COMBINATION" };
  const game = start(arranged([...broken, 13, 16], clubs));
  expect(apply(game, 0, play(...broken))).toEqual(error);
  const response = step(game, play(0, 4, 8, 13, 16));
  expect(apply(response, 1, play(...clubs))).toEqual(error);
});

test("a pass does not remove the responder and every successful play clears passes", () => {
  const s = start(arranged([0, 1], [8, 9], [4, 5]));
  let current = step(s, play(0, 1));
  current = step(current, pass);
  expect(current.passed).toBe(1);
  const reply = step(current, play(4, 5));
  expect(reply.passed).toBeNull();
  const reentry = step(step(reply, pass), play(8, 9));
  expect(reentry.top?.seat).toBe(1);
  const next = step(step(reentry, pass), pass);
  expect(next).toMatchObject({ phase: "lead", turn: 1, top: null, passed: null });
  expect(step(next, play(next.hands[1][0] as number)).turn).toBe(2);
});

test("two passes restore control and release both size and strength constraints", () => {
  const s = start(arranged([0, 1, 2, 3]));
  const lead = step(s, play(0, 3));
  const first = step(lead, pass);
  expect(first.hands).toBe(lead.hands);
  expect(first.top).toBe(lead.top);
  const again = step(first, pass);
  expect(again.turn).toBe(0);
  expect(step(again, play(1, 2)).top?.combo.kind).toBe("pair");
  expect(step(again, play(1)).top?.combo.kind).toBe("single");
});

test("rejects invalid inputs and unauthorized moves without mutating the prior state", () => {
  const s = start(arranged([0, 1, 4], [2, 3, 5, 6]));
  const original = structuredClone(s);
  for (const [action, error] of [
    [pass, "LEADER_CANNOT_PASS"],
    [play(4), "MUST_INCLUDE_4H"],
    [play(0, 4), "INVALID_COMBINATION"],
    [play(0, 0), "DUPLICATE_CARDS"],
    [play(0, 2), "CARD_NOT_IN_HAND"],
    [play(48), "INVALID_CARD"],
    [play(), "INVALID_COMBINATION"],
    [play(0, 1, 2, 3, 4, 5), "INVALID_COMBINATION"],
    [null, "INVALID_INPUT"],
    ["pass", "INVALID_INPUT"],
    [{ type: "other" }, "INVALID_INPUT"],
    [{ type: "play" }, "INVALID_INPUT"],
    [{ type: "pass", cardIds: [] }, "INVALID_INPUT"],
    [{ type: "play", cardIds: null }, "INVALID_COMBINATION"],
  ] as const)
    expect(apply(s, 0, action as Action)).toEqual({ ok: false, error });
  expect(apply(s, 1, play(2))).toEqual({ ok: false, error: "NOT_YOUR_TURN" });
  const lead = step(s, play(0, 1));
  expect(apply(lead, 1, play(5))).toEqual({ ok: false, error: "WRONG_SIZE" });
  const stronger = step(lead, play(2, 3));
  expect(preview([4, 5], [4, 5], stronger.top?.combo ?? null, false).ok).toBe(true);
  const high = step(step(s, play(0)), play(6));
  const back = step(high, pass);
  expect(apply(back, 0, play(1))).toEqual({ ok: false, error: "DOES_NOT_BEAT" });
  expect(s).toEqual(original);
});
