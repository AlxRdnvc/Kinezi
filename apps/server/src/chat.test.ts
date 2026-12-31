import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { Chat } from "./chat.ts";

test("chat enforces channel isolation, bounds, deduplication and shared member limits", () => {
  const chat = new Chat();
  const author = { id: randomUUID(), name: "Ana" };
  const send = (text: string, time = 0, channel = "lobby") =>
    chat.send(channel, author, { clientId: randomUUID(), text }, time);
  expect(send(" ".repeat(10)).ok).toBe(false);
  expect(send("a".repeat(501)).ok).toBe(false);
  const input = { clientId: randomUUID(), text: "Hello" };
  expect(chat.send("a", author, { ...input, tableId: "b" }, 0).ok).toBe(false);
  expect(chat.send("a", author, input, 0).ok).toBe(true);
  expect(chat.send("a", author, input, 0)).toMatchObject({ duplicate: true });
  expect(chat.send("a", author, { ...input, text: "Changed" }, 0).ok).toBe(false);
  for (let i = 0; i < 5; i++) expect(send("🎴").ok).toBe(true);
  expect(send("blocked", 9999, "b").ok).toBe(false);
  expect(send("allowed", 10000, "b").ok).toBe(true);
  expect(chat.history("a")).toHaveLength(1);
  expect(chat.history("b")).toHaveLength(1);
  for (let i = 1; i <= 51; i++) send(String(i), 10000 + i * 2000);
  expect(chat.history("lobby")).toHaveLength(50);
  expect(chat.history("lobby")[0]?.text).toBe("2");
});
test("shortcuts share table chat limits and retain the bubble marker", () => {
  const chat = new Chat(),
    author = { id: randomUUID(), name: "Sara" };
  const input = { clientId: randomUUID(), text: "Pusti ide sitno", quick: true };
  expect(chat.send("table", author, input)).toMatchObject({ ok: true, message: { quick: true } });
  expect(chat.send("table", author, { ...input, text: "a".repeat(41) }).ok).toBe(false);
  expect(chat.history("table")).toHaveLength(1);
});
