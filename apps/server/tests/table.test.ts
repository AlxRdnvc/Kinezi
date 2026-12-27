import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { SEATS } from "@kinezi/engine";
import { Table } from "../src/table.ts";

function setup() {
  const t = new Table();
  for (const s of SEATS) t.connect(String(s), s);
  const actor = String(t.project("0").view.turn);
  const move = {
    type: "play",
    cardIds: [0],
    expectedVersion: 0,
    dealId: 1,
    matchId: t.matchId,
    tableId: t.tableId,
    actionId: randomUUID(),
  };
  return { t, actor, move };
}
test("only a controller of this table can act and replays do not repeat a transition", () => {
  const { t, actor, move } = setup();
  const before = t.project(actor);
  expect(t.act("outsider", move)).toEqual({ ok: false, error: "FORBIDDEN" });
  for (const change of [
    { seat: 0 },
    { cardIds: [0, 0] },
    { cardIds: [48] },
    { expectedVersion: 1 },
    { dealId: 2 },
    { type: "pass" },
    { matchId: randomUUID() },
    { type: "next", cardIds: undefined },
  ]) {
    expect(t.act(actor, { ...move, ...change }).ok).toBe(false);
  }
  expect(t.project(actor)).toEqual(before);
  t.connect("other", before.view.self);
  expect(t.act("other", move).ok).toBe(false);
  t.take("other");
  expect(t.act(actor, move).ok).toBe(false);
  const first = t.act("other", move);
  expect(first.ok).toBe(true);
  expect(t.act("other", { ...move, actionId: randomUUID() })).toEqual({
    ok: false,
    error: "STALE",
  });
  expect(t.act("other", { ...move, cardIds: [1] })).toEqual({
    ok: false,
    error: "ACTION_ID_CONFLICT",
  });
  t.disconnect("other");
  expect(t.project(actor).control).toBe(true);
  t.disconnect(actor);
  t.connect("again", before.view.self);
  expect(t.act("again", move)).toEqual(first);
  expect(t.project("again").version).toBe(1);
});
test("offline seats wait for their own turn and only receive their private projection", () => {
  const { t, actor, move } = setup();
  const hands = SEATS.map((s) => t.project(String(s)).view.hand);
  expect(new Set(hands.flat()).size).toBe(48);
  const next = (Number(actor) + 1) % 3;
  t.disconnect(String(next));
  expect(t.act(actor, move).ok).toBe(true);
  expect(t.project(actor).view.turn).toBe(next);
  t.connect("back", next as 0 | 1 | 2);
  expect(t.project("back").view.hand).toEqual(hands[next]);
  expect(t.project("back").view.turn).toBe(next);
});

test("competing next-deal requests at the same version advance exactly once", () => {
  const { t, actor } = setup();
  const turn = () => {
    const { view, version } = t.project("0");
    return {
      view,
      version,
      base: { tableId: t.tableId, matchId: t.matchId, expectedVersion: version, dealId: view.deal },
    };
  };
  for (let i = 0; i < 46; i++) {
    const { view, base } = turn();
    const player = String(view.turn);
    const action =
      player === actor
        ? { type: "play", cardIds: [i === 0 ? 0 : Math.min(...t.project(actor).view.hand)] }
        : { type: "pass" };
    expect(t.act(player, { ...base, ...action, actionId: randomUUID() }).ok).toBe(true);
  }
  const { base } = turn();
  const proposals = SEATS.map(() => ({ ...base, type: "next", actionId: randomUUID() }));
  const replies = proposals.map((move, i) => t.act(String(i), move));
  expect(replies.map((r) => r.ok)).toEqual([true, false, false]);
  expect(t.act("0", proposals[0])).toEqual(replies[0]);
  expect(turn().version).toBe(47);
  expect(turn().view.deal).toBe(2);
});
