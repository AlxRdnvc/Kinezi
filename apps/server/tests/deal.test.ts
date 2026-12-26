import { expect, test } from "vitest";
import { deck, compareCards } from "@kinezi/engine";
import { secureDeal } from "../src/deal.ts";

test("the server crypto adapter deals a complete deck", () => {
  const hands = secureDeal();
  expect(hands.map((h) => h.length)).toEqual([16, 16, 16]);
  expect(hands.flat().sort(compareCards)).toEqual(deck());
});
