import { z } from "zod";

const id = z.uuid();
const version = z.int().nonnegative();
export const clubAuth = z.strictObject({
  protocol: z.literal(1),
  tableId: id.optional(),
  observe: z.literal(true).optional(),
});
export const directory = z.array(
  z.strictObject({
    id,
    status: z.enum(["waiting", "playing"]),
    deal: z.int().min(1).max(9).nullable().optional(),
    totals: z.array(z.int().min(0).max(144)).max(3).optional(),
    photos: z.array(id.nullable()).max(3).optional(),
    names: z.array(z.string()).min(1).max(3),
  }),
);
export type Directory = z.infer<typeof directory>;
export const command = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("create"), requestId: id }),
  z.strictObject({ type: z.literal("sit"), tableId: id }),
  z.strictObject({ type: z.literal("remove"), tableId: id, target: id, revision: version }),
  z.strictObject({ type: z.literal("depart"), tableId: id, matchId: id }),
  z.strictObject({ type: z.literal("leave"), tableId: id }),
  z.strictObject({ type: z.literal("ready"), tableId: id, ready: z.boolean() }),
  z.strictObject({
    type: z.literal("rematch"),
    tableId: id,
    matchId: id,
    revision: version,
    ready: z.boolean(),
  }),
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
  online: z.array(friend.extend({ photo: id.nullable().optional() })),
  tables: z.array(
    z.strictObject({
      id,
      host: id,
      revision: version,
      status: z.enum(["waiting", "playing", "finished"]),
      matchId: id.nullable(),
      version,
      remaining: version.optional(),
      countdown: version.optional(),
      seats: z
        .array(
          friend.extend({
            photo: id.nullable().optional(),
            seat: z.int().min(0).max(2),
            ready: z.boolean(),
          }),
        )
        .max(3),
      votes: z.array(id).max(2),
    }),
  ),
});
export type LobbyView = z.infer<typeof lobby>;
export type Command = z.infer<typeof command>;

const quick = z.literal(true).optional();
export const chatInput = z
  .strictObject({ clientId: id, text: z.string().max(500).trim().min(1), quick })
  .refine((m) => !m.quick || m.text.length <= 40);
export const chatMessage = z.strictObject({
  id,
  author: friend,
  quick,
  text: z.string().min(1).max(500),
  sentAt: z.iso.datetime(),
});
export const chatLog = z.array(chatMessage).max(50);
export type ChatMessage = z.infer<typeof chatMessage>;

export const voiceJoin = z.strictObject({ tableId: id, fallback: z.boolean().optional() });
export const voicePacket = z
  .string()
  .length(856)
  .regex(/^[A-Za-z0-9+/]{854}==$/);
export const voicePeer = id;
export const voiceStatus = z.strictObject({ muted: z.boolean(), deafened: z.boolean() });
export const voiceMembers = z.array(friend.extend(voiceStatus.shape)).max(3);
export type VoiceMember = z.infer<typeof voiceMembers>[number];
const signal = z.union([
  z.strictObject({ type: z.enum(["offer", "answer"]), sdp: z.string().min(1).max(3300) }),
  z.strictObject({
    candidate: z.string().max(700),
    sdpMid: z.string().max(16).nullable(),
    sdpMLineIndex: z.int().min(0).max(10).nullable(),
    usernameFragment: z.string().max(256).nullable().optional(),
  }),
]);
export const outgoing = z.strictObject({ to: id, signal });
export const incoming = z.strictObject({ from: id, signal });
export type VoiceSignal = z.infer<typeof signal>;
