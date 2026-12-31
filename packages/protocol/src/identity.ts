import { z } from "zod";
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
export const login = z.strictObject({ name });
export const PHOTO_SIZE = 160;
export const member = z.strictObject({ id: z.uuid(), name, photo: z.uuid().nullable().optional() });
export type Member = z.infer<typeof member>;
export const normalizeName = (value: string) => value.toLowerCase().normalize("NFKC");

export const directoryMembers = z.array(member.extend({ family: z.boolean().optional() }));
export const familyChange = z.strictObject({ id: z.uuid(), family: z.boolean() });

export const phrase = z
  .string()
  .max(40)
  .trim()
  .min(1)
  .regex(/[\p{L}\p{N}]/u);
export const shortcuts = z.strictObject({
  enabled: z.boolean(),
  messages: z.tuple([phrase, phrase, phrase]),
});
export type Shortcuts = z.infer<typeof shortcuts>;
