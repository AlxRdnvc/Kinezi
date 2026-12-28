import { type Cards, type Hands, type Three, cardError } from "./cards.ts";
import { type Combo, beats, classify } from "./combinations.ts";

export const SEATS = Object.freeze([0, 1, 2] as const);
export type Seat = (typeof SEATS)[number];
export type Players = Three<string>;
export type Points = Three<number>;
export type Score = Readonly<{ winner: Seat; points: Points }>;
export type Action = Readonly<{ type: "play"; cardIds: Cards }> | Readonly<{ type: "pass" }>;
export type Top = Readonly<{ seat: Seat; combo: Combo }>;

type Turn =
  | { phase: "lead"; turn: Seat; top: null; passed: null }
  | { phase: "respond"; turn: Seat; top: Top; passed: Seat | null }
  | { phase: "betweenDeals" | "finished" | "abandoned"; turn: null; top: Top | null; passed: null };

export type Match = Readonly<
  Turn & {
    players: Players;
    firstDealer: Seat;
    deal: number;
    initial: Hands;
    hands: Hands;
    actions: readonly Action[];
    scores: readonly Score[];
  }
>;

export type RuleError =
  | "INVALID_INPUT"
  | "NOT_YOUR_TURN"
  | "LEADER_CANNOT_PASS"
  | "INVALID_CARD"
  | "DUPLICATE_CARDS"
  | "CARD_NOT_IN_HAND"
  | "INVALID_COMBINATION"
  | "MUST_INCLUDE_4H"
  | "WRONG_SIZE"
  | "DOES_NOT_BEAT"
  | "MATCH_FINISHED"
  | "DEAL_NOT_ACTIVE";
type Result<T> = { ok: true; value: T } | { ok: false; error: RuleError };

export const nextSeat = (seat: Seat): Seat => ((seat + 1) % 3) as Seat;
export const dealer = (state: Match): Seat => ((state.firstDealer + state.deal - 1) % 3) as Seat;
export const mustInclude4H = (state: Match) =>
  state.deal === 1 && state.actions.length === 0 && state.phase === "lead";
export const counts = (hands: Hands): Points => [hands[0].length, hands[1].length, hands[2].length];

export function startMatch(players: Players, firstDealer: Seat, hands: Hands): Match {
  return openDeal(players, firstDealer, hands, []);
}

// Internal restoration entry point. Only previously validated scores may be supplied.
export function openDeal(
  players: Players,
  firstDealer: Seat,
  input: Hands,
  scores: readonly Score[],
): Match {
  if (
    !Array.isArray(players) ||
    players.length !== 3 ||
    new Set(players).size !== 3 ||
    !SEATS.every((i) => typeof players[i] === "string" && players[i].trim().length > 0) ||
    !SEATS.includes(firstDealer)
  )
    throw new RangeError("INVALID_SEATS");
  if (
    !Array.isArray(input) ||
    input.length !== 3 ||
    !SEATS.every((i) => Array.isArray(input[i]) && input[i].length === 16) ||
    cardError([...input[0], ...input[1], ...input[2]])
  )
    throw new RangeError("INVALID_DEAL");
  const hands: Hands = [input[0].slice(), input[1].slice(), input[2].slice()];
  const turn = scores.at(-1)?.winner ?? (hands.findIndex((hand) => hand.includes(0)) as Seat);
  return {
    players: [players[0], players[1], players[2]],
    firstDealer,
    deal: scores.length + 1,
    initial: hands,
    hands,
    actions: [],
    scores,
    phase: "lead",
    turn,
    top: null,
    passed: null,
  };
}

export function advanceDeal(state: Match, hands: Hands): Match {
  if (state.phase !== "betweenDeals") throw new RangeError("CANNOT_ADVANCE");
  return openDeal(state.players, state.firstDealer, hands, state.scores);
}

export function abandon(state: Match): Match {
  if (state.phase === "finished" || state.phase === "abandoned")
    throw new RangeError("MATCH_FINISHED");
  return { ...state, phase: "abandoned", turn: null, passed: null };
}

// This check can also run in the browser with only a private hand and the public table.
export function preview(
  hand: Cards,
  ids: Cards,
  top: Combo | null,
  opening: boolean,
): Result<Combo> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 5)
    return { ok: false, error: "INVALID_COMBINATION" };
  const error = cardError(ids);
  if (error) return { ok: false, error };
  if (!ids.every((id) => hand.includes(id))) return { ok: false, error: "CARD_NOT_IN_HAND" };
  const combo = classify(ids);
  if (!combo) return { ok: false, error: "INVALID_COMBINATION" };
  if (opening && !ids.includes(0)) return { ok: false, error: "MUST_INCLUDE_4H" };
  if (top) {
    if (ids.length !== top.cardIds.length) return { ok: false, error: "WRONG_SIZE" };
    if (!beats(combo, top)) return { ok: false, error: "DOES_NOT_BEAT" };
  }
  return { ok: true, value: combo };
}

// The pool is public. Never inspect which seats hold the outstanding cards.
function unbeatable(actions: readonly Action[], cards: Cards) {
  const size = cards.length;
  if (size > 4) return false;
  const high = Math.max(...cards);
  const played = new Set<number>();
  for (const action of actions)
    if (action.type === "play") for (const id of action.cardIds) played.add(id);
  // Walk from the strongest suit downward. A pair of the same rank can
  // still beat this pair if its highest remaining suit is stronger.
  for (let base = 44; base >= high - (high % 4); base -= 4) {
    let available = 0;
    let best = -1;
    for (let id = base + 3; id >= base; id--) {
      if (played.has(id)) continue;
      if (!available) best = id;
      if (++available === size && best > high) return false;
    }
  }
  return true;
}

export function strongestCards(state: Match) {
  if (state.phase !== "lead") return;
  const play = state.actions.at(-3);
  if (
    play?.type === "play" &&
    (unbeatable(state.actions, play.cardIds) ||
      SEATS.every((i) => i === state.turn || state.hands[i].length < play.cardIds.length))
  )
    return play.cardIds.slice();
  return undefined;
}

export function apply(state: Match, seat: Seat, action: Action): Result<Match> {
  let result = applyRecorded(state, seat, action);
  while (result.ok && result.value.phase === "respond") {
    const next = result.value;
    const ids = next.top.combo.cardIds;
    if (next.hands[next.turn].length >= ids.length && !unbeatable(next.actions, ids)) break;
    result = applyRecorded(next, next.turn, { type: "pass" });
  }
  return result;
}

// Replaying a saved action must never insert a second pair of passes.
export function applyRecorded(state: Match, seat: Seat, action: Action): Result<Match> {
  if (state.phase === "finished" || state.phase === "abandoned")
    return { ok: false, error: "MATCH_FINISHED" };
  if (state.turn === null) return { ok: false, error: "DEAL_NOT_ACTIVE" };
  if (state.turn !== seat) return { ok: false, error: "NOT_YOUR_TURN" };
  if (!action || typeof action !== "object") return { ok: false, error: "INVALID_INPUT" };
  if (action.type === "pass") {
    if (Object.keys(action).length !== 1) return { ok: false, error: "INVALID_INPUT" };
    if (state.phase === "lead") return { ok: false, error: "LEADER_CANNOT_PASS" };
    const actions: Action[] = [...state.actions, { type: "pass" }];
    if (state.passed === null) {
      return { ok: true, value: { ...state, actions, turn: nextSeat(seat), passed: seat } };
    }
    return {
      ok: true,
      value: { ...state, actions, phase: "lead", turn: state.top.seat, top: null, passed: null },
    };
  }
  if (action.type !== "play" || Object.keys(action).length !== 2)
    return { ok: false, error: "INVALID_INPUT" };
  const check = preview(
    state.hands[seat],
    action.cardIds,
    state.top?.combo ?? null,
    mustInclude4H(state),
  );
  if (!check.ok) return check;
  const combo = check.value;
  const hands: [Cards, Cards, Cards] = [...state.hands];
  hands[seat] = hands[seat].filter((c) => !combo.cardIds.includes(c));
  const actions: Action[] = [...state.actions, { type: "play", cardIds: combo.cardIds }];
  const top = { seat, combo };
  if (hands[seat].length === 0) {
    const scores = [...state.scores, { winner: seat, points: counts(hands) }];
    return {
      ok: true,
      value: {
        ...state,
        hands,
        actions,
        top,
        passed: null,
        turn: null,
        scores,
        phase: state.deal === 9 ? "finished" : "betweenDeals",
      },
    };
  }
  return {
    ok: true,
    value: { ...state, hands, actions, top, passed: null, phase: "respond", turn: nextSeat(seat) },
  };
}

export function totals(scores: readonly Score[]): Points {
  const sums: [number, number, number] = [0, 0, 0];
  for (const score of scores) for (const seat of SEATS) sums[seat] += score.points[seat];
  return sums;
}

export function lowestSeats(points: Points): Seat[] {
  const low = Math.min(...points);
  return SEATS.filter((i) => points[i] === low);
}

function strongestView(state: Match): { strongest?: number[] | undefined } {
  const strongest = strongestCards(state);
  return strongest ? { strongest } : {};
}

export function viewFor(state: Match, playerId: string) {
  const self = state.players.indexOf(playerId);
  if (self < 0) return null;
  return { ...publicView(state), self: self as Seat, hand: state.hands[self as Seat].slice() };
}
export function publicView(state: Match) {
  const sums = totals(state.scores);
  const top = state.top;
  return {
    ...strongestView(state),
    players: state.players.slice(),

    counts: counts(state.hands),
    deal: state.deal,
    dealer: dealer(state),
    phase: state.phase,
    turn: state.turn,
    passed: state.passed,
    mustInclude4H: mustInclude4H(state),
    top: top && { seat: top.seat, kind: top.combo.kind, cardIds: top.combo.cardIds.slice() },
    scores: state.scores.map(({ points }, i) => ({ deal: i + 1, points: points.slice() })),
    totals: sums,
    lowest: state.phase === "finished" ? lowestSeats(sums) : null,
  };
}
