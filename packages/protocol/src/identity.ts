import { z } from "zod";
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const avatar = z.enum(["hearts", "diamonds", "spades", "clubs"]);
export const name = z
  .string()
  .max(96)
  .transform((s) => s.normalize("NFKC").trim().replace(/ +/g, " "))
  .refine(
    (s) =>
      Array.from(s).length >= 2 &&
      Array.from(s).length <= 24 &&
      /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u.test(s),
  );
export const profileInput = z.strictObject({ invite: token, name, avatar: avatar.nullish() });
export const recoveryInput = z.strictObject({ recoveryCode: token });
export const issueInput = z.strictObject({ kind: z.literal("club") });
export const inviteId = z.strictObject({ id: z.uuid() });
export const member = z.strictObject({
  id: z.uuid(),
  name,
  avatar: avatar.nullable(),
  owner: z.boolean(),
});
export const identity = z.strictObject({ player: member, recoveryCode: token });
export const invitation = z.strictObject({ id: z.uuid(), expiresAt: z.iso.datetime() });
export const issued = invitation.extend({ token });
export const account = z.strictObject({ player: member, invitations: z.array(invitation) });
export type Account = z.infer<typeof account>;
export type Identity = z.infer<typeof identity>;
