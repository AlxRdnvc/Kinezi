import { expect, test } from "vitest";
import { scoreLabels } from "./scoreLabels.ts";

test("the score strip distinguishes similar names without expanding the columns", () => {
  expect(scoreLabels(["Ana", "Ada", "Luka"])).toEqual(["AN", "AD", "L"]);
  expect(scoreLabels(["Adam", "Ada", "Žika"])).toEqual(["AM", "AD", "Ž"]);
  expect(scoreLabels(["Adam", "Ada (bot)", "Luka (bot)"])).toEqual(["AM", "AD", "L"]);
  expect(new Set(scoreLabels(["Mika", "Miki", "Miko"])).size).toBe(3);
  expect(new Set(scoreLabels(["Ana", "AnA", "Anica"])).size).toBe(3);
});
