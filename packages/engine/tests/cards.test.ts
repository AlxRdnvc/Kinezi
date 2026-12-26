import { expect, test } from "vitest";
import { RANKS, SUITS, isCard, rank, suit, cardError, deck, compareCards } from "../src/cards.ts";

test("all card IDs round-trip, weakest first", () => {
  expect(RANKS.join(" ")).toBe("4 5 6 7 8 9 10 J Q K A 2");
  expect(SUITS).toEqual(["hearts", "diamonds", "spades", "clubs"]);
  const cards = deck();
  expect(cards).toHaveLength(48);
  expect(cardError(cards)).toBeNull();
  for (const [i, a] of cards.entries()) {
    expect(a).toBe(i);
    expect(rank(a) * 4 + suit(a)).toBe(i);
    for (const b of cards) {
      const order = rank(a) - rank(b) || suit(a) - suit(b);
      expect(Math.sign(compareCards(a, b))).toBe(Math.sign(order));
    }
  }
});

test("rejects out-of-range, non-integer, coerced and repeated cards", () => {
  for (const id of [-1, 48, NaN, Infinity, 2.5, null, "0", true, undefined, {}]) {
    expect(isCard(id)).toBe(false);
    expect(cardError([1, id])).toBe("INVALID_CARD");
  }
  expect(cardError([0, 47, 0])).toBe("DUPLICATE_CARDS");
  expect(cardError(new Array(2))).toBe("INVALID_CARD");
  expect(() => compareCards(1, 48)).toThrow(RangeError);
  expect(() => rank(-1)).toThrow(RangeError);
  expect(() => suit(1.5)).toThrow(RangeError);
});
