import type { RandomIndex } from "../src/deal.ts";

// Mulberry32 for reproducible test fixtures and simulations only.
export function seeded(seed: number): RandomIndex {
  let state = seed >>> 0;
  return (limit) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return Math.floor((((x ^ (x >>> 14)) >>> 0) * limit) / 2 ** 32);
  };
}
