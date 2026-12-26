import { z } from "zod";
const id = z.uuid();
const version = z.int().nonnegative();
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const clubAuth = z.strictObject({ protocol: z.literal(1), tableId: id.optional() });
export const seatLink = z.strictObject({ tableId: id, token });
export const command = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("create"), requestId: id }),
  z.strictObject({ type: z.literal("join"), tableId: id, token }),
  z.strictObject({ type: z.literal("link"), tableId: id }),
  z.strictObject({ type: z.literal("leave"), tableId: id }),
  z.strictObject({ type: z.literal("ready"), tableId: id, ready: z.boolean() }),
  z.strictObject({ type: z.literal("start"), tableId: id, revision: version, requestId: id }),
  z.strictObject({
    type: z.literal("vote"),
    tableId: id,
    matchId: id,
    absent: id,
    version,
    confirm: z.boolean(),
  }),
]);
const friend = z.strictObject({ id, name: z.string() });
export const lobby = z.strictObject({
  online: z.array(friend),
  tables: z.array(
    z.strictObject({
      id,
      host: id,
      revision: version,
      status: z.enum(["waiting", "playing"]),
      matchId: id.nullable(),
      version,
      seats: z.array(friend.extend({ seat: z.int().min(0).max(2), ready: z.boolean() })).max(3),
      votes: z.array(id).max(2),
    }),
  ),
});
export type LobbyView = z.infer<typeof lobby>;
export type Command = z.infer<typeof command>;
