import { type Match, type Seat, advanceDeal, apply } from "@kinezi/engine";
import type { Intent } from "@kinezi/protocol";
import { secureDeal } from "./deal.ts";

export function fingerprintOf(move: Intent) {
  return JSON.stringify([
    move.dealId,
    move.expectedVersion,
    move.type,
    move.type === "play" ? move.cardIds.slice().sort((a, b) => a - b) : [],
  ]);
}

export function transition(match: Match, seat: Seat, move: Intent) {
  if (move.type === "next")
    return match.phase === "betweenDeals" ? advanceDeal(match, secureDeal()) : null;
  const result = apply(
    match,
    seat,
    move.type === "pass" ? { type: "pass" } : { type: "play", cardIds: move.cardIds },
  );
  return result.ok ? result.value : null;
}
