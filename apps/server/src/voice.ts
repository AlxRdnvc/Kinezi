import type { Socket } from "socket.io";
import { voiceJoin, voiceStatus, outgoing, type VoiceMember } from "@kinezi/protocol/lobby";

type Participant = { socket: Socket; member: VoiceMember; table: string };

export class Calls {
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
      if (
        !(await allowed(table).catch(() => false)) ||
        generation !== attempt ||
        !socket.connected ||
        this.active.has(id)
      )
        return reply(false);
      this.active.set(id, { socket, table, member: { id, name, muted: false, deafened: false } });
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
