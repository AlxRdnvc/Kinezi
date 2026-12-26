export const RANKS = Object.freeze([
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
  "2",
] as const);
export const SUITS = Object.freeze(["hearts", "diamonds", "spades", "clubs"] as const);
export type CardId = number;
export type Cards = readonly CardId[];
export type Three<T> = readonly [T, T, T];
export type Hands = Three<Cards>;

export function isCard(id: unknown): id is CardId {
  return typeof id === "number" && Number.isInteger(id) && id >= 0 && id < 48;
}

export function cardError(ids: readonly unknown[]) {
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (!isCard(id)) return "INVALID_CARD";
    if (ids.indexOf(id) !== i) return "DUPLICATE_CARDS";
  }
  return null;
}

function checked(id: CardId) {
  if (!isCard(id)) throw new RangeError("INVALID_CARD");
  return id;
}

export const rank = (id: CardId) => Math.floor(checked(id) / 4);
export const suit = (id: CardId) => checked(id) % 4;
export const compareCards = (left: CardId, right: CardId) => checked(left) - checked(right);
export const deck = () => Array.from({ length: 48 }, (_, id) => id);
