import { expect, test } from "vitest";
import {
  abandon,
  advanceDeal,
  apply,
  dealer,
  lowestSeats,
  mustInclude4H,
  SEATS,
  startMatch,
  totals,
  viewFor,
  type Hands,
  type Match,
  type Players,
  type Seat,
} from "../src/index.ts";
import { arranged, pass, play, players, start, step, sweep } from "./fixtures.ts";

test("validate the full deal and players before a game starts", () => {
  const h = arranged();
  for (const input of [
    null,
    [],
    [h[0], h[1]],
    [h[0], h[1], []],
    [h[0], h[0], h[2]],
    [h[0], h[1], new Array(16)],
    [h[0], h[1], [...h[2].slice(0, 15), 48]],
  ]) {
    expect(() => start(input as unknown as Hands)).toThrow("INVALID_DEAL");
  }
  for (const bad of [null, ["a"], ["a", "a", "c"], ["a", " ", "c"], ["a", 5, "b"]]) {
    expect(() => startMatch(bad as unknown as Players, 0, h)).toThrow("INVALID_SEATS");
  }
  expect(() => startMatch(players, 3 as Seat, h)).toThrow("INVALID_SEATS");
  expect(() => advanceDeal(start(), h)).toThrow("CANNOT_ADVANCE");
});

test("ninth deal ends the match immediately and starter and dealer rotate independently", () => {
  let state = start(arranged([], [0]));
  const dealers: Seat[] = [];
  for (let deal = 1; deal <= 9; deal++) {
    dealers.push(dealer(state));
    expect(state.turn).toBe(1);
    expect(state.deal).toBe(deal);
    expect(mustInclude4H(state)).toBe(deal === 1);
    state = sweep(state);
    expect(state.scores).toHaveLength(deal);
    expect(state.scores.at(-1)).toEqual({ points: [16, 0, 16], winner: 1 });
    expect(state.turn).toBeNull();
    expect(totals(state.scores)).toEqual([deal * 16, 0, deal * 16]);
    if (deal < 9) {
      expect(state.phase).toBe("betweenDeals");
      expect(apply(state, 1, pass)).toEqual({ ok: false, error: "DEAL_NOT_ACTIVE" });
      state = advanceDeal(state, arranged([0]));
    }
  }
  expect(dealers).toEqual([2, 0, 1, 2, 0, 1, 2, 0, 1]);
  expect(state.phase).toBe("finished");
  expect(viewFor(state, "a")?.lowest).toEqual([1]);
  expect(apply(state, 2, play(32))).toEqual({ ok: false, error: "MATCH_FINISHED" });
  expect(() => advanceDeal(state, arranged())).toThrow("CANNOT_ADVANCE");
  expect(() => abandon(state)).toThrow("MATCH_FINISHED");
});

test("multiple final cards end the deal before a response, even when opponents could beat it", () => {
  let s = start();
  for (let id = 0; id < 12; id++) s = step(step(step(s, play(id)), pass), pass);
  s = step(s, play(12, 13, 14, 15));
  expect(s.phase).toBe("betweenDeals");
  expect(s.top?.combo.kind).toBe("poker");
  expect(apply(s, 1, play(16, 17, 18, 19)).ok).toBe(false);
  expect(s.scores).toEqual([{ winner: 0, points: [0, 16, 16] }]);
});

test("draws include only seats tied for lowest", () => {
  expect(lowestSeats([6, 5, 5])).toEqual([1, 2]);
  expect(lowestSeats([2, 7, 2])).toEqual([0, 2]);
  expect(lowestSeats([7, 7, 7])).toEqual([0, 1, 2]);
  expect(lowestSeats([9, 8, 9])).toEqual([1]);
});

test("abandonment is terminal, has no winners and cannot be repeated", () => {
  for (const previous of [start(), sweep(start())]) {
    const s = abandon(previous);
    expect(s.turn).toBeNull();
    expect(viewFor(s, "b")?.lowest).toBeNull();
    expect(apply(s, 0, pass).ok).toBe(false);
    expect(() => advanceDeal(s, arranged())).toThrow();
    expect(() => abandon(s)).toThrow();
  }
});

test("every viewer gets a copied hand and only explicitly public data", () => {
  const s = step(step(start(), play(0)), pass);
  expect(viewFor(s, "outsider")).toBeNull();
  for (const seat of SEATS) {
    const view = viewFor(s, players[seat]);
    expect(view).toEqual({
      players,
      self: seat,
      hand: s.hands[seat],
      counts: [15, 16, 16],
      deal: 1,
      dealer: 2,
      phase: "respond",
      turn: 2,
      passed: 1,
      mustInclude4H: false,
      top: { seat: 0, kind: "single", cardIds: [0] },
      scores: [],
      totals: [0, 0, 0],
      lowest: null,
    });
    view?.hand.pop();
    view?.players.pop();
    view?.top?.cardIds.pop();
    expect(s.hands[seat].length).toBe(seat === 0 ? 15 : 16);
    expect(s.players).toEqual(players);
    expect(s.top?.combo.cardIds).toEqual([0]);
  }
  const a = arranged();
  const b: Hands = [a[0], a[2], a[1]];
  expect(viewFor(start(a), "a")).toEqual(viewFor(start(b), "a"));
});

test("the engine copies input, canonicalizes plays and retains the order of survivors", () => {
  const input = arranged().map((hand) => hand.slice());
  const before = start(input as unknown as Hands);
  const ids = [3, 0];
  const after = step(before, { type: "play", cardIds: ids });
  ids.pop();
  input[0]?.pop();
  expect(before.hands[0].length).toBe(16);
  expect(after.top?.combo.cardIds).toEqual([0, 3]);
  expect(after.hands[0]).toEqual([1, 2, ...before.hands[0].slice(4)]);
});

test("two-way and three-way draws arise from complete legal matches", () => {
  const [low, middle, high] = arranged();
  for (const scenario of [
    { wins: [0, 1, 0, 1, 0, 1, 0, 1, 2], points: [76, 76, 127], draw: [0, 1] },
    { wins: [0, 1, 2, 0, 1, 2, 0, 1, 2], points: [93, 93, 93], draw: [0, 1, 2] },
  ] as const) {
    let match: Match | undefined;
    let starter: Seat = 2;
    for (const winner of scenario.wins) {
      const hand = (seat: Seat) => (seat === starter ? low : seat === winner ? high : middle);
      const hands: Hands = [hand(0), hand(1), hand(2)];
      match = match ? advanceDeal(match, hands) : start(hands);
      expect(match.turn).toBe(starter);
      match = step(match, play(0));
      if (match.turn !== winner) match = step(match, pass);
      match = step(match, play(32), winner);
      match = sweep(step(step(match, pass), pass));
      expect(match.scores.at(-1)?.winner).toBe(winner);
      starter = winner;
    }
    if (!match) throw Error("Empty schedule");
    expect(viewFor(match, "a")).toMatchObject({
      phase: "finished",
      lowest: scenario.draw,
      totals: scenario.points,
    });
  }
});

test("a final response scores immediately with unequal penalties", () => {
  const b = Array.from({ length: 16 }, (_, i) => 16 + i);
  let s = step(start(arranged([0], b, [32, 8])), play(0));
  for (const id of b.slice(0, 14)) {
    s = step(s, play(id), 1);
    s = step(step(s, pass), pass);
  }
  // C takes control and leads low. A passes and B goes out on the response.
  s = step(s, play(30), 1);
  s = step(s, play(32), 2);
  s = step(step(s, pass), pass);
  s = step(s, play(8), 2);
  s = step(s, pass, 0);
  s = step(s, play(31), 1);
  expect(s.phase).toBe("betweenDeals");
  expect(s.scores).toEqual([{ points: [15, 0, 14], winner: 1 }]);
  expect(advanceDeal(s, arranged([0])).turn).toBe(1);
});
