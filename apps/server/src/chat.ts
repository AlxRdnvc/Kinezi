import { randomUUID } from "node:crypto";
import { type ChatMessage, chatInput } from "@kinezi/protocol/lobby";

type Entry = { clientId: string; message: ChatMessage };

export class Chat {
  private logs = new Map<string, Entry[]>();
  private recent = new Map<string, number[]>();

  history(channel: string) {
    return (this.logs.get(channel) ?? []).map((e) => e.message);
  }

  send(channel: string, author: { id: string; name: string }, raw: unknown, now = Date.now()) {
    const parsed = chatInput.safeParse(raw);
    if (!parsed.success) return { ok: false } as const;
    const { clientId, text } = parsed.data;
    const entries = this.logs.get(channel) ?? [];
    const existing = entries.find(
      (e) => e.clientId === clientId && e.message.author.id === author.id,
    );
    if (existing)
      return existing.message.text === text
        ? ({ ok: true, duplicate: true } as const)
        : ({ ok: false } as const);
    for (const [key, times] of this.recent) {
      if ((times.at(-1) ?? 0) <= now - 10000) this.recent.delete(key);
    }
    const times = (this.recent.get(author.id) ?? []).filter((t) => t > now - 10000);
    if (times.length >= 6) return { ok: false } as const;
    this.recent.set(author.id, [...times, now]);
    const message = {
      id: randomUUID(),
      author: { id: author.id, name: author.name },
      text,
      ...(parsed.data.quick && channel !== "lobby" ? { quick: true as const } : {}),
      sentAt: new Date(now).toISOString(),
    };
    entries.push({ clientId, message });
    if (entries.length > 50) entries.shift();
    this.logs.delete(channel);
    this.logs.set(channel, entries);
    if (this.logs.size > 64) {
      const oldest = this.logs.keys().next().value;
      if (oldest) this.logs.delete(oldest);
    }
    return { ok: true, duplicate: false, message } as const;
  }
}
