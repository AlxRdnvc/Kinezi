import {
  type Action,
  type Match,
  type Seat,
  SEATS,
  MAX_DEAL_ACTIONS,
  startMatch,
  deal,
  advanceDeal,
  apply,
  legalActions,
  dealer,
  viewFor,
} from "../src/index.ts";
import { reference } from "../tests/reference.ts";
import { seeded } from "./seed.ts";

function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error(detail);
}

// Independent ownership ledger. Each card belongs to exactly one seat or
// has been played. Do not rely on the engine's history to reconstruct ownership.
function checkHands(s: Match, owners: Uint8Array, seen: Uint8Array, played: number) {
  seen.fill(0);
  let total = played;
  for (const seat of SEATS) {
    for (const id of s.hands[seat]) {
      check(owners[id] === seat && seen[id] === 0, "Lost, duplicated or transferred card");
      seen[id] = 1;
      total++;
    }
  }
  check(total === 48, "Incomplete deck");
}

function transition(s: Match, seat: Seat, action: Action) {
  const result = apply(s, seat, action);
  check(result.ok, "Generated action rejected");
  const next = result.value;
  const auto = action.type === "play" && next.phase === "lead";
  const following = ((seat + 1) % 3) as Seat;
  const sizeNeeded =
    action.type === "play" ? action.cardIds.length : (s.top?.combo.cardIds.length ?? 0);
  const skip =
    next.turn !== null &&
    s.hands[following].length < sizeNeeded &&
    (action.type === "play" || s.passed === null);
  check(
    next.actions.length === s.actions.length + (auto ? 3 : skip ? 2 : 1) && next.deal === s.deal,
    "Invalid action sequence",
  );

  if (action.type === "pass") {
    check(s.phase === "respond", "Leader passed");
    if (s.passed === null && !skip) {
      check(
        next.phase === "respond" &&
          next.turn === following &&
          next.passed === seat &&
          next.top === s.top,
        "Bad first pass",
      );
    } else {
      check(
        next.phase === "lead" && next.turn === s.top.seat && !next.top && next.passed === null,
        "Bad trick reset",
      );
    }
  } else {
    const value = reference(action.cardIds);
    check(value, "Bad play shape");
    if (s.top) {
      const prior = reference(s.top.combo.cardIds);
      check(
        prior &&
          action.cardIds.length === s.top.combo.cardIds.length &&
          (value.tier > prior.tier || (value.tier === prior.tier && value.key > prior.key)),
        "Illegal response",
      );
    } else if (s.deal === 1 && s.actions.length === 0)
      check(action.cardIds.includes(0), "Missing 4H");
    const size = action.cardIds.length;
    const outstanding = next.hands.flat();
    const canBeat =
      size === 5 ||
      outstanding.some(
        (id) =>
          id > Math.max(...action.cardIds) &&
          outstanding.filter((other) => other >> 2 === id >> 2).length >= size,
      );
    if (auto) {
      check(
        (!canBeat || SEATS.every((i) => i === seat || s.hands[i].length < size)) &&
          next.turn === seat &&
          next.top === null &&
          next.passed === null &&
          next.actions.slice(-2).every((a) => a.type === "pass"),
        "Incorrect automatic lead",
      );
    } else {
      check(
        next.top?.seat === seat &&
          next.passed === (skip ? following : null) &&
          next.top.combo.cardIds.length === action.cardIds.length &&
          action.cardIds.every((id) => next.top?.combo.cardIds.includes(id)),
        "Wrong public play",
      );
      if (!next.hands[seat].length) {
        check(
          next.turn === null && next.phase === (s.deal === 9 ? "finished" : "betweenDeals"),
          "Late deal closure",
        );
      } else
        check(
          canBeat &&
            next.phase === "respond" &&
            next.turn === (skip ? (following + 1) % 3 : following) &&
            next.hands[next.turn].length >= size,
          "Wrong responder",
        );
    }
  }
  check(
    next.scores.length === s.scores.length + (next.turn === null ? 1 : 0),
    "Inconsistent score count",
  );
  return next;
}

function simulateOne(seed: number) {
  const rng = seeded(seed);
  const firstDealer = rng(3) as Seat;
  let state = startMatch(["a", "b", "c"], firstDealer, deal(rng));
  const owners = new Uint8Array(48);
  const seen = new Uint8Array(48);
  const sums: [number, number, number] = [0, 0, 0];
  let moves = 0,
    longest = 0;
  let opener = state.hands.findIndex((hand) => hand.includes(0));
  for (let n = 1; n <= 9; n++) {
    if (n > 1) state = advanceDeal(state, deal(rng));
    check(
      state.deal === n &&
        state.turn === opener &&
        state.phase === "lead" &&
        state.actions.length === 0,
      "Bad opening",
    );
    check(dealer(state) === (firstDealer + n - 1) % 3, "Dealer rotation");
    owners.fill(3);
    for (const seat of SEATS) {
      check(state.hands[seat].length === 16, "Wrong hand size");
      for (const id of state.hands[seat]) owners[id] = seat;
    }
    let played = 0,
      steps = 0;
    checkHands(state, owners, seen, played);
    while (state.turn !== null) {
      check(++steps <= MAX_DEAL_ACTIONS, "Deal exceeded legal bound");
      const seat = state.turn;
      const legal = legalActions(state, seat);
      const action = legal[rng(legal.length)];
      check(action, "No available action");
      if (action.type === "play")
        for (const id of action.cardIds) {
          check(owners[id] === seat, "Foreign or duplicate play");
          owners[id] = 3;
          played++;
        }
      state = transition(state, seat, action);
      checkHands(state, owners, seen, played);
    }
    const score = state.scores[n - 1];
    check(
      score && score.winner === state.top?.seat && state.hands[score.winner].length === 0,
      "Wrong deal winner",
    );
    for (const seat of SEATS) {
      const points = state.hands[seat].length;
      check(
        score.points[seat] === points && (seat === score.winner || points > 0),
        "Wrong penalty",
      );
      sums[seat] += points;
    }
    opener = score.winner;
    longest = Math.max(longest, steps);
    moves += steps;
  }
  const view = viewFor(state, "a");
  check(view?.phase === "finished" && view.scores.length === 9 && view.lowest, "Incomplete match");
  const minimum = Math.min(...sums);
  for (const seat of SEATS) {
    check(
      view.totals[seat] === sums[seat] && view.lowest.includes(seat) === (sums[seat] === minimum),
      "Wrong final standings",
    );
  }
  return { moves, longest, sums, draw: view.lowest.length > 1 };
}

export function simulate(matches: number, seed: number) {
  if (
    !Number.isSafeInteger(matches) ||
    matches < 1 ||
    matches > 2 ** 32 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed >= 2 ** 32
  )
    throw new RangeError("Expected a positive match count and a uint32 seed");
  let moves = 0,
    longestDeal = 0,
    draws = 0;
  const penalties = [0, 0, 0] as [number, number, number];
  for (let index = 0; index < matches; index++) {
    const matchSeed = (seed + index) >>> 0;
    try {
      const result = simulateOne(matchSeed);
      moves += result.moves;
      longestDeal = Math.max(longestDeal, result.longest);
      if (result.draw) draws++;
      for (const seat of SEATS) penalties[seat] += result.sums[seat];
    } catch (cause) {
      throw new Error(
        `Reproduce match ${index + 1} with pnpm sim --matches 1 --seed ${matchSeed}`,
        { cause },
      );
    }
  }
  return {
    matches,
    seed,
    deals: matches * 9,
    moves,
    longestDeal,
    draws,
    movesPerDeal: moves / (matches * 9),
    averagePenalty: penalties.map((sum) => sum / matches),
  };
}
