import { expect, test } from "vitest";
import { apply, restore, serialize, viewFor } from "../src/index.ts";
import { arranged, pass, play, step, start } from "./fixtures.ts";

function lead(ids: number[]) {
  const game = start(arranged([0, ...ids]));
  return step(step(step(game, play(0)), pass), pass);
}
test("the highest remaining single leads freely and survives replay", () => {
  let game = lead([47, 46, 45]);
  for (const id of [47, 46, 45]) {
    game = step(game, play(id));
    expect(game).toMatchObject({ phase: "lead", turn: 0, top: null, passed: null });
    expect(viewFor(game, "b")?.strongest).toEqual([id]);
    expect(restore(serialize(game))).toEqual(game);
    expect(apply(game, 0, pass).ok).toBe(false);
  }
  expect(step(game, play(1, 2)).phase).toBe("respond");
});
test("a stronger pair is possible even if its two cards are held separately", () => {
  const game = step(start(arranged([0, 44, 45], [46], [47])), play(0));
  const again = step(step(game, pass), pass);
  expect(step(again, play(44, 45)).phase).toBe("respond");
});
test("suit, depleted ranks and five-card exceptions", () => {
  for (const ids of [
    [44, 47],
    [44, 45, 46],
    [44, 45, 46, 47],
  ]) {
    expect(step(lead(ids), play(...ids)).turn).toBe(0);
  }
  for (const ids of [
    [44, 45, 46],
    [44, 45, 46, 47],
  ]) {
    const game = step(lead([...ids, 40, 43]), play(...ids));
    expect(step(game, play(40, 43)).turn).toBe(0);
  }
  for (const ids of [
    [27, 31, 35, 39, 43],
    [44, 45, 46, 40, 41],
    [24, 29, 32, 36, 40],
  ]) {
    const game = step(lead(ids), play(...ids));
    expect(game.phase).toBe("respond");
    expect(step(step(game, pass), pass).turn).toBe(0);
  }
});
