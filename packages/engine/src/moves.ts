import { type Cards, cardError, rank, suit } from "./cards.ts";
import { type Combo, beats, classify } from "./combinations.ts";
import { type Match, type Seat, type Action, mustInclude4H } from "./match.ts";

function choose(group: Cards, size: number, emit: (cards: number[]) => void) {
  const picked: number[] = [];
  function visit(first: number) {
    if (picked.length === size) {
      emit(picked);
      return;
    }
    for (let i = first; i <= group.length - size + picked.length; i++) {
      picked.push(group[i] as number);
      visit(i + 1);
      picked.pop();
    }
  }
  visit(0);
}

// Generate candidate shapes directly. Only classify potential plays, and let
// the same comparison rules as the live game decide which candidates beat top.
export function legalPlays(hand: Cards, top: Combo | null, opening: boolean): Cards[] {
  if (!Array.isArray(hand) || hand.length > 16 || cardError(hand))
    throw new RangeError("INVALID_HAND");
  const result: Cards[] = [];
  const size = top?.cardIds.length;
  const offer = (ids: Cards) => {
    if (opening && !ids.includes(0)) return;
    const combo = classify(ids);
    if (combo && (!top || beats(combo, top))) result.push(combo.cardIds);
  };
  if (!size || size === 1) for (const id of hand) offer([id]);
  if (size === 1 || hand.length < 2) return result;

  const byRank = Array.from({ length: 12 }, (): number[] => []);
  const bySuit = Array.from({ length: 4 }, (): number[] => []);
  for (const id of hand) {
    byRank[rank(id)]?.push(id);
    bySuit[suit(id)]?.push(id);
  }
  if (size !== 5) {
    for (const group of byRank) {
      for (let n = size ?? 2; n <= (size ?? 4) && n <= group.length; n++) choose(group, n, offer);
    }
  }
  if ((size && size < 5) || hand.length < 5) return result;

  for (const group of bySuit) if (group.length >= 5) choose(group, 5, offer);
  if (top?.kind === "flush") return result;

  for (const triples of byRank) {
    if (triples.length < 3) continue;
    for (const pairs of byRank) {
      if (pairs === triples || pairs.length < 2) continue;
      choose(triples, 3, (triple) => choose(pairs, 2, (pair) => offer([...triple, ...pair])));
    }
  }
  if (top?.kind === "full") return result;

  // All same-suit runs were already generated in the flush pass.
  const run: number[] = [];
  function extend(r: number) {
    if (run.length === 5) {
      if (!run.every((id) => suit(id) === suit(run[0] as number))) offer(run);
      return;
    }
    for (const id of byRank[r] as number[]) {
      run.push(id);
      extend(r + 1);
      run.pop();
    }
  }
  for (let start = 0; start <= 6; start++) extend(start);
  return result;
}

export function legalActions(state: Match, seat: Seat): Action[] {
  if (state.turn === null || seat !== state.turn) return [];
  const actions = legalPlays(state.hands[seat], state.top?.combo ?? null, mustInclude4H(state)).map(
    (cardIds): Action => ({ type: "play", cardIds }),
  );
  if (state.phase === "respond") actions.push({ type: "pass" });
  return actions;
}
