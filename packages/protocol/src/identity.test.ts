import { expect, test } from "vitest";
import { login, name, normalizeName } from "./identity.ts";
test("normalize names before checking club limits", () => {
  expect(name.parse("  Ａna   Čović  ")).toBe("Ana Čović");
  expect(name.parse(" Ива ")).toBe("Ива");
  for (const value of ["  ", "A", "x".repeat(25), "👀", "Iv\u200ba", "<b>name</b>"])
    expect(name.safeParse(value).success).toBe(false);
});
test("name alone identifies a player and extra credentials or roles are rejected", () => {
  expect(normalizeName(login.parse({ name: " ＣＯＬＥ " }).name)).toBe("cole");
  for (const extra of [
    { owner: true },
    { invite: "unused" },
    { playerId: 1 },
    { password: "test" },
  ])
    expect(login.safeParse({ name: "Cole", ...extra }).success).toBe(false);
});
