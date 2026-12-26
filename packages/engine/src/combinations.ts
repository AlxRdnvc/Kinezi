import { type Cards, cardError, rank, suit } from "./cards.ts";

const sets = ["single", "pair", "triple", "poker"] as const;
const tiers = { single: 0, pair: 0, triple: 0, poker: 0, kenta: 1, full: 2, flush: 3 };

export type Kind = keyof typeof tiers;
export type Combo = Readonly<{ kind: Kind; cardIds: Cards; strength: number }>;

// Card IDs already encode the rank-then-suit ordering used for tie breaks.
export function classify(ids: Cards): Combo | null {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 5 || cardError(ids)) return null;
  const cardIds = ids.slice().sort((a, b) => a - b);
  const high = cardIds[ids.length - 1] as number;
  if (ids.length < 5) {
    if (rank(cardIds[0] as number) !== rank(high)) return null;
    const kind = sets[ids.length - 1] as Kind;
    return { kind, cardIds, strength: ids.length <= 2 ? high : rank(high) };
  }
  if (cardIds.every((c) => suit(c) === suit(high)))
    return { kind: "flush", cardIds, strength: high };
  const ranks = cardIds.map(rank);
  const [a, b, c, d, e] = ranks as [number, number, number, number, number];
  if (a === b && d === e && (c === a || c === e)) return { kind: "full", cardIds, strength: c };
  if (e < 11 && ranks.every((r, i) => r === a + i))
    return { kind: "kenta", cardIds, strength: high };
  return null;
}

export function beats(candidate: Combo, top: Combo): boolean {
  if (candidate.cardIds.length !== top.cardIds.length) return false;
  if (candidate.kind !== top.kind) return tiers[candidate.kind] > tiers[top.kind];
  return candidate.strength > top.strength;
}
