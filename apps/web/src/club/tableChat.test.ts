import { expect, test } from "vitest";
import { mergeTableChat } from "./tableChat.ts";

test("the open table keeps older messages and merges overlapping sync windows once in send order", () => {
  const messages = Array.from({ length: 65 }, (_, i) => ({
    id: String(i),
    author: { id: "1", name: "Sara" },
    text: String(i),
    sentAt: new Date(i * 1000).toISOString(),
  }));
  const local = [...messages.slice(0, 58), ...messages.slice(63)];
  expect(mergeTableChat(local, messages.slice(-50))).toEqual(messages);
  expect(mergeTableChat(local, [])).toEqual(local);
});
