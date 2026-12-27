import {
  type Action,
  type Match,
  type Players,
  type Seat,
  SEATS,
  apply,
  deal,
  startMatch,
  advanceDeal,
  legalActions,
  viewFor,
} from "@kinezi/engine";
import type { PlayerView } from "../table/view.ts";
import { defaultPlayers } from "../i18n/sr.ts";

export type Mode = "practice" | "shared";
export type LocalGame = Readonly<{ id: string; mode: Mode; match: Match; covered: boolean }>;
const random = (limit: number) => Math.floor(Math.random() * limit);

export function newGame(mode: Mode = "practice", players: Players = defaultPlayers): LocalGame {
  return {
    id: crypto.randomUUID(),
    mode,
    match: startMatch(players, random(3) as Seat, deal(random)),
    covered: mode === "shared",
  };
}

export function viewer(game: LocalGame): Seat {
  if (game.mode === "practice") return 0;
  return game.match.turn ?? game.match.top?.seat ?? 0;
}

export function project(game: LocalGame): PlayerView {
  const seat = viewer(game);
  const view = viewFor(game.match, game.match.players[seat]);
  if (!view) throw Error("Invalid local seat");
  if (game.covered || game.match.turn === null) view.hand = [];
  return view;
}

export function act(game: LocalGame, seat: Seat, action: Action): LocalGame {
  if (game.covered) return game;
  const result = apply(game.match, seat, action);
  if (!result.ok) return game;
  return {
    ...game,
    match: result.value,
    covered: game.mode === "shared" && result.value.turn !== null,
  };
}

export function nextDeal(game: LocalGame): LocalGame {
  return { ...game, match: advanceDeal(game.match, deal(random)), covered: game.mode === "shared" };
}

// Practice only. Prefer large plays with a low maximum card.
export function computerMove(game: LocalGame): LocalGame {
  const { match } = game;
  if (game.mode !== "practice" || match.turn === null || match.turn === 0) return game;
  const options = legalActions(match, match.turn);
  const choice = options.reduce((best, move) => {
    if (move.type === "pass") return best;
    if (best.type === "pass" || move.cardIds.length > best.cardIds.length) return move;
    if (
      move.cardIds.length === best.cardIds.length &&
      Math.max(...move.cardIds) < Math.max(...best.cardIds)
    )
      return move;
    return best;
  });
  return act(game, match.turn, choice);
}

export function validNames(names: Players) {
  return (
    SEATS.every((i) => names[i].trim().length > 0) &&
    new Set(names.map((name) => name.trim().normalize("NFKC").toLowerCase())).size === 3
  );
}
