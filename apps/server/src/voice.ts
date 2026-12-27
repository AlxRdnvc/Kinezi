import { VoiceBudget } from "./voice-budget.ts";
import type { Database } from "./db.ts";
import type { Socket } from "socket.io";
import {
  voicePacket,
  voicePeer,
  voiceJoin,
  voiceStatus,
  outgoing,
  type VoiceMember,
} from "@kinezi/protocol/lobby";

type Participant = {
  socket: Socket;
  member: VoiceMember;
  table: string;
  fallback: boolean;
  relay: Set<string>;
};

export class Calls {
  private budget: VoiceBudget;
  constructor(db: Database) {
    this.budget = new VoiceBudget(db);
  }
  private active = new Map<string, Participant>();
  private announce(table: string) {
    const peers = [...this.active.values()].filter((p) => p.table === table);
    const roster = peers.map((p) => p.member);
    for (const p of peers) p.socket.emit("voice:members", roster);
  }
  close(table: string) {
    for (const [id, p] of this.active)
      if (p.table === table) {
        this.active.delete(id);
        p.socket.emit("voice:end");
      }
  }
  attach(socket: Socket, id: string, name: string, allowed: (table: string) => Promise<boolean>) {
    let generation = 0;
    const leave = () => {
      generation++;
      const p = this.active.get(id);
      if (p?.socket !== socket) return;
      this.active.delete(id);
      for (const other of this.active.values()) other.relay.delete(id);
      this.announce(p.table);
    };
    socket.on("disconnect", leave);
    socket.on("voice:leave", leave);
    socket.on("voice:join", async (raw: unknown, reply: unknown) => {
      if (typeof reply !== "function") return;
      const input = voiceJoin.safeParse(raw);
      if (!input.success) return reply(false);
      const table = input.data.tableId;
      const attempt = ++generation;
      if (this.active.has(id)) return reply("duplicate");
      if (
        !(await allowed(table).catch(() => false)) ||
        generation !== attempt ||
        !socket.connected ||
        this.active.has(id)
      )
        return reply(false);
      this.active.set(id, {
        socket,
        table,
        fallback: input.data.fallback === true,
        relay: new Set(),
        member: { id, name, muted: false, deafened: false },
      });
      reply(true);
      this.announce(table);
    });
    socket.on("voice:status", (raw: unknown) => {
      const p = this.active.get(id);
      const status = voiceStatus.safeParse(raw);
      if (p?.socket !== socket || !status.success) return;
      Object.assign(p.member, status.data);
      this.announce(p.table);
    });
    socket.on("voice:relay", (raw: unknown) => {
      const from = this.active.get(id);
      const target = voicePeer.safeParse(raw);
      const peer = target.success ? this.active.get(target.data) : undefined;
      if (
        from?.socket !== socket ||
        !from.fallback ||
        !peer?.fallback ||
        peer === from ||
        peer.table !== from.table ||
        from.relay.has(peer.member.id)
      )
        return;
      from.relay.add(peer.member.id);
      peer.relay.add(id);
      socket.emit("voice:relay", peer.member.id);
      peer.socket.emit("voice:relay", id);
    });
    let windowStart = 0,
      frames = 0;
    socket.on("voice:audio", async (raw: unknown) => {
      const from = this.active.get(id);
      if (from?.socket !== socket || from.member.muted || !from.relay.size) return;
      const now = Date.now();
      if (now - windowStart >= 1000) {
        frames = 0;
        windowStart = now;
      }
      if (++frames > 18 || !voicePacket.safeParse(raw).success) return;
      const recipients = [...this.active.values()].filter(
        (p) =>
          p.table === from.table &&
          p !== from &&
          p.relay.has(id) &&
          from.relay.has(p.member.id) &&
          !p.member.deafened,
      );
      if (!recipients.length) return;
      const result = await this.budget.take(recipients.length);
      if (this.active.get(id) !== from || from.member.muted) return;
      if (result === "limit") {
        socket.emit("voice:limit");
        leave();
        return;
      }
      if (result !== "ok") return;
      for (const p of recipients)
        if (this.active.get(p.member.id) === p && !p.member.deafened)
          p.socket.volatile.emit("voice:audio", id, raw);
    });
    socket.on("voice:signal", (raw: unknown) => {
      const p = this.active.get(id);
      const input = outgoing.safeParse(raw);
      if (p?.socket !== socket || !input.success) return;
      const peer = this.active.get(input.data.to);
      if (peer && peer !== p && peer.table === p.table)
        peer.socket.emit("voice:signal", { from: id, signal: input.data.signal });
    });
  }
}
