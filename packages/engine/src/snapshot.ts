import type { Hands } from "./cards.ts";
import {
  type Action,
  type Match,
  type Players,
  type Points,
  type Score,
  type Seat,
  SEATS,
  abandon,
  applyRecorded,
  openDeal,
} from "./match.ts";

// At most 46 plays can occur before a hand empties. Only non-final plays can be
// followed by passes and a third consecutive pass is impossible.
export const MAX_DEAL_ACTIONS = 46 + 45 * 2;

export function serialize(state: Match): string {
  return JSON.stringify({
    schema: 1,
    players: state.players,
    firstDealer: state.firstDealer,
    previous: state.scores.slice(0, state.deal - 1).map((s) => s.points),
    initial: state.initial,
    actions: state.actions,
    phase: state.phase,
  });
}

function previousScore(points: Points): Score {
  if (
    !Array.isArray(points) ||
    points.length !== 3 ||
    !points.every((p) => Number.isInteger(p) && p >= 0 && p <= 16) ||
    points.filter((p) => p === 0).length !== 1
  )
    throw new RangeError("INVALID_SCORE");
  return { points: [points[0], points[1], points[2]], winner: points.indexOf(0) as Seat };
}

// Rebuild derived fields by replaying only this deal through normal validation.
// Match ID, durable version and receipt checks belong to the server envelope.
export function restore(json: string): Match | null {
  try {
    const data: unknown = JSON.parse(json);
    if (!data || typeof data !== "object") return null;
    const s = data as Record<string, unknown>;
    if (
      s.schema !== 1 ||
      Object.keys(s).length !== 7 ||
      !Array.isArray(s.previous) ||
      s.previous.length >= 9 ||
      !Array.isArray(s.actions) ||
      s.actions.length > MAX_DEAL_ACTIONS ||
      !SEATS.includes(s.firstDealer as Seat)
    )
      return null;
    let state = openDeal(
      s.players as Players,
      s.firstDealer as Seat,
      s.initial as Hands,
      s.previous.map(previousScore),
    );
    for (const action of s.actions) {
      if (state.turn === null) return null;
      const result = applyRecorded(state, state.turn, action as Action);
      if (!result.ok) return null;
      state = result.value;
    }
    if (s.phase === "abandoned") return abandon(state);
    return state.phase === s.phase ? state : null;
  } catch {
    return null;
  }
}
