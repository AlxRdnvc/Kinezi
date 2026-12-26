import { afterEach, expect, test, vi } from "vitest";
import { readOrder, reconcile, reorder, saveOrder, sortHand } from "./order.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("reconcile keeps survivor order and appends missing cards in dealt order", () => {
  const hand = [7, 3, 4, 0, 1];
  expect(reconcile(hand, [0, 4, 47, 0, null, "3", -1])).toEqual([0, 4, 7, 3, 1]);
  expect(reconcile(hand, { cards: [0] })).toEqual(hand);
  expect(reconcile([], [1, 2, 3])).toEqual([]);
});

test("insertion in either direction and explicit sorts preserve the original hand", () => {
  const hand = Object.freeze([7, 3, 4, 0, 1]);
  expect(reorder(hand, 0, 4)).toEqual([3, 4, 0, 1, 7]);
  expect(reorder(hand, 4, 0)).toEqual([1, 7, 3, 4, 0]);
  expect(reorder(hand, -1, 1)).toEqual(hand);
  expect(reorder(hand, 3, hand.length)).toEqual(hand);
  expect(sortHand(hand, "suit")).toEqual([0, 4, 1, 3, 7]);
  expect(sortHand(hand, "rank")).toEqual([0, 1, 3, 4, 7]);
});

test("reject malformed storage and isolate each player and deal", () => {
  const stored = new Map<string, string>([["bad", "{"]]);
  vi.stubGlobal("localStorage", {
    setItem: (key: string, value: string) => stored.set(key, value),
    getItem: (key: string) => stored.get(key),
    removeItem: (key: string) => stored.delete(key),
  });
  expect(readOrder("bad", [0, 1])).toEqual([0, 1]);
  saveOrder("a:1:0", [3, 1, 0]);
  expect(readOrder("a:1:0", [0, 3])).toEqual([3, 0]);
  expect(readOrder("a:1:1", [0, 3])).toEqual([0, 3]);
  expect(readOrder("a:2:0", [0, 3])).toEqual([0, 3]);
  saveOrder("a:1:0", null);
  expect(stored.has("a:1:0")).toBe(false);
});

test("a blocked store preserves order for handoffs until the local deal ends", () => {
  vi.stubGlobal("localStorage", undefined);
  expect(readOrder("blocked", [3, 7])).toEqual([3, 7]);
  saveOrder("blocked", [7, 3, 4]);
  expect(readOrder("blocked", [3, 7])).toEqual([7, 3]);
  saveOrder("blocked", null);
  expect(readOrder("blocked", [3, 7])).toEqual([3, 7]);
});
