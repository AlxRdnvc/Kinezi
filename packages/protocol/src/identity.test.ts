import { expect, test } from "vitest";
import { profileInput, recoveryInput, issueInput, name } from "./identity.ts";
test("normalize names before checking club limits", () => {
  expect(name.parse("  Ａna   Čović  ")).toBe("Ana Čović");
  expect(name.parse(" Ива ")).toBe("Ива");
  for (const value of ["  ", "A", "x".repeat(25), "👀", "Iv\u200ba", "<b>name</b>"])
    expect(name.safeParse(value).success).toBe(false);
});
test("profile, recovery and invitation commands reject actor and role injection", () => {
  const invite = "a".repeat(43);
  expect(profileInput.safeParse({ name: "Mika", invite, avatar: "hearts" }).success).toBe(true);
  for (const extra of [
    { owner: true },
    { avatar: "invalid" },
    { invite: "short" },
    { playerId: 1 },
  ])
    expect(profileInput.safeParse({ name: "Mika", invite, ...extra }).success).toBe(false);
  expect(recoveryInput.safeParse({ recoveryCode: invite, player: "other" }).success).toBe(false);
  expect(issueInput.safeParse({ kind: "club", remaining: 5 }).success).toBe(false);
});
