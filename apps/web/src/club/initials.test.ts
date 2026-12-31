import { shortcuts } from "@kinezi/protocol/identity";
import { expect, test } from "vitest";
import { initials } from "./initials.ts";

test("custom labels use up to three uppercase letters", () => {
  expect(
    [
      "Pljusaaaaaa!!!!",
      "Pusti ide sitno",
      "Bravo",
      "Jedan dva tri četiri",
      "Čekaj malo",
      "😊 Šta?!",
    ].map(initials),
  ).toEqual(["PLJ", "PIS", "BRA", "JDT", "ČM", "ŠTA"]);
  const parse = (messages: string[]) => shortcuts.safeParse({ enabled: true, messages }).success;
  expect(parse(["da", "ne", "još"])).toBe(true);
  expect(parse(["da", "ne"])).toBe(false);
  expect(parse(["da", "  ", "ne"])).toBe(false);
  expect(parse(["da", "ne", "a".repeat(41)])).toBe(false);
});
