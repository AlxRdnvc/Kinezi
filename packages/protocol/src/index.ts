import { z } from "zod";

export const STRONGEST_MS = 3000;
const id = z.uuid();
const seat = z.union([z.literal(0), z.literal(1), z.literal(2)]);
const deal = z.int().min(1).max(9);
const version = z.int().nonnegative();
const cards = (max: number) =>
  z
    .array(z.int().min(0).max(47))
    .max(max)
    .refine((values) => new Set(values).size === values.length);
const triple = <T extends z.ZodType>(item: T) => z.tuple([item, item, item]);
const points = triple(z.int().min(0).max(16));
const base = { tableId: id, matchId: id, actionId: id, dealId: deal, expectedVersion: version };
export const intent = z.discriminatedUnion("type", [
  z.strictObject({ ...base, type: z.literal("play"), cardIds: cards(5).min(1) }),
  z.strictObject({ ...base, type: z.literal("pass") }),
  z.strictObject({ ...base, type: z.literal("next") }),
]);
export const auth = z.strictObject({ protocol: z.literal(1), token: id });
export const control = z.strictObject({ tableId: id, takeOver: z.literal(true) });
export const sync = z.strictObject({ tableId: id });
export const state = z.strictObject({
  tableId: id,
  matchId: id,
  version,
  control: z.boolean(),
  online: triple(z.boolean()),
  view: z.strictObject({
    players: triple(z.string().min(1).max(24)),
    photos: triple(id.nullable()).optional(),
    self: seat,
    hand: cards(16),
    counts: points,
    deal,
    dealer: seat,
    phase: z.enum(["lead", "respond", "betweenDeals", "finished", "abandoned"]),
    turn: seat.nullable(),
    passed: seat.nullable(),
    mustInclude4H: z.boolean(),
    strongest: cards(5).min(1).optional(),
    top: z
      .strictObject({
        seat,
        kind: z.enum(["single", "pair", "triple", "poker", "kenta", "full", "flush"]),
        cardIds: cards(5).min(1),
      })
      .nullable(),
    scores: z.array(z.strictObject({ deal, points })).max(9),
    totals: triple(z.int().min(0).max(144)),
    lowest: z.array(seat).max(3).nullable(),
  }),
});
export const observation = state
  .omit({ control: true })
  .extend({ view: state.shape.view.omit({ self: true, hand: true }) });
export const ack = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true),
    data: z.strictObject({ actionId: id, matchId: id, acceptedVersion: version }),
  }),
  z.strictObject({
    ok: z.literal(false),
    error: z.enum(["INVALID", "FORBIDDEN", "STALE", "ACTION_ID_CONFLICT", "ILLEGAL"]),
  }),
]);
export type Intent = z.infer<typeof intent>;
export type State = z.infer<typeof state>;
export type Ack = z.infer<typeof ack>;

export const matchHistory = z
  .array(
    z.strictObject({
      id,
      finishedAt: z.iso.datetime(),
      players: triple(z.string().min(1).max(24)),
      scores: z.array(z.strictObject({ deal, points })).length(9),
      totals: triple(z.int().min(0).max(144)),
      lowest: z.array(seat).min(1).max(3),
    }),
  )
  .max(20);
export type MatchHistory = z.infer<typeof matchHistory>;

export const standings = z.array(
  z.strictObject({
    rank: z.int().positive(),
    name: z.string().min(1).max(24),
    self: z.boolean(),
    matches: z.int().positive(),
    wins: z.int().nonnegative(),
    deals: z.int().nonnegative(),
    photo: z.uuid().nullable(),
    seconds: z.int().nonnegative(),
    thirds: z.int().nonnegative(),
    draws: z.int().nonnegative(),
    penalties: z.int().nonnegative(),
  }),
);
export type Standings = z.infer<typeof standings>;
