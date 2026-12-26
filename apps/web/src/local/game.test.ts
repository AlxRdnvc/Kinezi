import { afterEach, expect, test, vi } from "vitest";
import { legalActions, MAX_DEAL_ACTIONS, SEATS } from "@kinezi/engine";
import { act, computerMove, newGame, nextDeal, project, validNames, viewer } from "./game.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("player names are distinct after trimming, case and Unicode normalization", () => {
  expect(validNames([" Ana ", "ana", "Mika"])).toBe(false);
  expect(validNames(["Ćira", "C\u0301ira", "Mika"])).toBe(false);
  expect(validNames(["A", " ", "C"])).toBe(false);
  expect(validNames(["Ana", "Ćira", "Mika"])).toBe(true);
});

test("the dealer is drawn independently of the opening card", () => {
  const random = vi.spyOn(Math, "random").mockReturnValue(0.999);
  for (const seat of SEATS) {
    // Keep the unshuffled deck so seat zero always has the opening card.
    random.mockReturnValueOnce((seat + 0.5) / 3);
    const view = project(newGame());
    expect(view.dealer).toBe(seat);
    expect(view.turn).toBe(0);
    expect(view.hand).toContain(0);
  }
});

test("a shared game cannot move under cover, after a wrong turn or from an invalid lead", () => {
  const game = newGame("shared");
  const first = viewer(game);
  const lead = { type: "play", cardIds: [0] } as const;
  expect(project(game).hand).toEqual([]);
  expect(act(game, first, lead)).toBe(game);
  expect(computerMove(game)).toBe(game);
  const revealed = { ...game, covered: false };
  expect(project(revealed).hand).toEqual(game.match.hands[first]);
  expect(act(revealed, first, { type: "pass" })).toBe(revealed);
  const next = act(revealed, first, lead);
  expect(next.covered).toBe(true);
  expect(project(next).hand).toEqual([]);
  expect(viewer(next)).not.toBe(first);
  const second = { ...next, covered: false };
  expect(act(second, first, { type: "pass" })).toBe(second);
  expect(() => nextDeal(next)).toThrow("CANNOT_ADVANCE");
});

test("practice only advances by human play, a legal computer move or a manual deal change", () => {
  vi.spyOn(Math, "random").mockReturnValue(0.47);
  let game = newGame();
  for (let deal = 1; deal <= 9; deal++) {
    const { firstDealer, turn } = game.match;
    expect(game.match.deal).toBe(deal);
    if (deal > 1) expect(turn).toBe(game.match.scores.at(-1)?.winner);
    expect(project(game).dealer).toBe((firstDealer + deal - 1) % 3);
    let actions = 0;
    while (game.match.turn !== null) {
      expect(++actions).toBeLessThanOrEqual(MAX_DEAL_ACTIONS);
      const before = game;
      const seat = before.match.turn;
      expect(project(game).hand).toEqual(game.match.hands[0]);
      if (seat === 0) {
        expect(computerMove(game)).toBe(game);
        const choice = legalActions(game.match, 0)[0];
        if (!choice) throw Error("Missing legal play");
        game = act(game, 0, choice);
      } else game = computerMove(game);
      expect(game).not.toBe(before);
    }
    expect(game.match.scores).toHaveLength(deal);
    expect(project(game).hand).toEqual([]);
    expect(computerMove(game)).toBe(game);
    if (deal < 9) game = nextDeal(game);
  }
  expect(game.match.phase).toBe("finished");
  expect(() => nextDeal(game)).toThrow("CANNOT_ADVANCE");
});
