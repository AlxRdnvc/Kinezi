import {
  type Action,
  type Cards,
  type Hands,
  type Match,
  type Seat,
  apply,
  deck,
  startMatch,
} from "../src/index.ts";

export const players = ["a", "b", "c"] as const;
export function arranged(a: Cards = [], b: Cards = [], c: Cards = []): Hands {
  const rest = deck().filter((id) => ![...a, ...b, ...c].includes(id));
  const fill = (hand: Cards) => [...hand, ...rest.splice(0, 16 - hand.length)];
  return [fill(a), fill(b), fill(c)];
}
export const play = (...cardIds: number[]): Action => ({ type: "play", cardIds });
export const pass = { type: "pass" } as const;
export const start = (hands: Hands = arranged()) => startMatch(players, 2, hands);
export function step(state: Match, action: Action, seat: Seat | null = state.turn) {
  if (seat === null) throw Error("No turn");
  const result = apply(state, seat, action);
  if (!result.ok) throw Error(result.error);
  return result.value;
}

// A leader can always empty their hand when both opponents pass.
export function sweep(state: Match) {
  const seat = state.turn;
  if (seat === null) throw Error("Inactive deal");
  let current: Match = state;
  for (const card of state.hands[seat]) {
    current = step(current, play(card));
    if (current.phase === "respond") current = step(step(current, pass), pass);
  }
  return current;
}
