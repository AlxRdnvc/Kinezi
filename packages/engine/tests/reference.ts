// Deliberately independent. No imports from the engine, no pruning by hand structure.
export function* subsets(
  hand: readonly number[],
  size: number,
  start = 0,
  prefix: number[] = [],
): Generator<number[]> {
  if (prefix.length === size) {
    yield prefix.slice();
    return;
  }
  for (let i = start; i <= hand.length - size + prefix.length; i++) {
    prefix.push(hand[i] as number);
    yield* subsets(hand, size, i + 1, prefix);
    prefix.pop();
  }
}

const shapes = ["single", "pair", "triple", "poker", "kenta", "full", "flush"] as const;
const runs = new Set([
  "0,1,2,3,4",
  "1,2,3,4,5",
  "2,3,4,5,6",
  "3,4,5,6,7",
  "4,5,6,7,8",
  "5,6,7,8,9",
  "6,7,8,9,10",
]);

// Only called on unique subsets of a known deck.
export function reference(ids: readonly number[]) {
  const counts = new Map<number, number>();
  const suits = new Set<number>();
  for (const id of ids) {
    const r = id >> 2;
    counts.set(r, (counts.get(r) ?? 0) + 1);
    suits.add(id & 3);
  }
  const high = Math.max(...ids);
  if (ids.length <= 4 && counts.size === 1)
    return { tier: ids.length - 1, key: ids.length >= 3 ? high >> 2 : high };
  if (ids.length === 5) {
    if (suits.size === 1) return { tier: 6, key: high };
    if (counts.size === 2) for (const [r, n] of counts) if (n === 3) return { tier: 5, key: r };
    if (counts.size === 5 && runs.has([...counts.keys()].sort((a, b) => a - b).join(",")))
      return { tier: 4, key: high };
  }
  return null;
}
export function referenceShape(ids: readonly number[]) {
  const value = reference(ids);
  return value ? { kind: shapes[value.tier], strength: value.key } : null;
}
export function referencePlays(
  hand: readonly number[],
  top: readonly number[] | null,
  opening: boolean,
) {
  const result: string[] = [];
  const table = top && reference(top);
  for (let size = 1; size <= 5; size++)
    for (const ids of subsets(hand, size)) {
      if ((top && top.length !== size) || (opening && !ids.includes(0))) continue;
      const value = reference(ids);
      if (
        value &&
        (!table || value.tier > table.tier || (value.tier === table.tier && value.key > table.key))
      )
        result.push(ids.sort((a, b) => a - b).join(","));
    }
  return result.sort();
}
