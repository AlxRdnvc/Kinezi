import { type Hands, deck } from "./cards.ts";

export type RandomIndex = (exclusiveLimit: number) => number;

export function deal(randomIndex: RandomIndex): Hands {
  const cards = deck();
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    if (!Number.isInteger(j) || j < 0 || j > i) throw new RangeError("INVALID_RANDOM_INDEX");
    const current = cards[i] as number;
    cards[i] = cards[j] as number;
    cards[j] = current;
  }
  return [cards.slice(0, 16), cards.slice(16, 32), cards.slice(32)];
}
