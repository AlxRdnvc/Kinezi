import { randomInt, randomUUID } from "node:crypto";
import { type Seat, apply, advanceDeal, startMatch, viewFor } from "@kinezi/engine";
import { type Ack, type State, intent, state } from "@kinezi/protocol";
import { secureDeal } from "./deal.ts";

const failure = (error: Extract<Ack, { ok: false }>["error"]): Ack => ({ ok: false, error });

// All methods run synchronously to completion on one Node event loop.
// No I/O or await between checking control and committing a receipt.
export class Table {
  readonly tableId = randomUUID();
  readonly matchId = randomUUID();
  private match = startMatch(["Cole", "Nikola", "Ana"], randomInt(3) as Seat, secureDeal());
  private version = 0;
  private clients = new Map<string, Seat>();
  private controllers = new Map<Seat, string>();
  private receipts = new Map<string, { fingerprint: string; receipt: Ack }>();

  connect(client: string, seat: Seat) {
    this.clients.set(client, seat);
    if (!this.controllers.has(seat)) this.controllers.set(seat, client);
  }
  disconnect(client: string) {
    const seat = this.clients.get(client);
    this.clients.delete(client);
    if (seat !== undefined && this.controllers.get(seat) === client) this.controllers.delete(seat);
  }
  take(client: string) {
    const seat = this.clients.get(client);
    if (seat !== undefined) this.controllers.set(seat, client);
  }
  project(client: string): State {
    const seat = this.clients.get(client);
    if (seat === undefined) throw Error("Unknown connection");
    const online = new Set(this.clients.values());
    return state.parse({
      tableId: this.tableId,
      matchId: this.matchId,
      version: this.version,
      control: this.controllers.get(seat) === client,
      online: [online.has(0), online.has(1), online.has(2)],
      view: viewFor(this.match, this.match.players[seat]),
    });
  }
  act(client: string, input: unknown): Ack {
    const seat = this.clients.get(client);
    if (seat === undefined || this.controllers.get(seat) !== client) return failure("FORBIDDEN");
    const parsed = intent.safeParse(input);
    if (!parsed.success) return failure("INVALID");
    const move = parsed.data;
    if (move.tableId !== this.tableId || move.matchId !== this.matchId) return failure("FORBIDDEN");
    const key = `${seat}/${move.actionId}`;
    const fingerprint = JSON.stringify([
      move.dealId,
      move.expectedVersion,
      move.type,
      move.type === "play" ? move.cardIds.slice().sort((a, b) => a - b) : [],
    ]);
    const prior = this.receipts.get(key);
    if (prior)
      return prior.fingerprint === fingerprint ? prior.receipt : failure("ACTION_ID_CONFLICT");
    if (move.expectedVersion !== this.version || move.dealId !== this.match.deal)
      return failure("STALE");
    if (move.type === "next") {
      if (this.match.phase !== "betweenDeals") return failure("ILLEGAL");
      this.match = advanceDeal(this.match, secureDeal());
    } else {
      const result = apply(
        this.match,
        seat,
        move.type === "pass" ? { type: "pass" } : { type: "play", cardIds: move.cardIds },
      );
      if (!result.ok) return failure("ILLEGAL");
      this.match = result.value;
    }
    this.version++;
    const receipt: Ack = {
      ok: true,
      data: { matchId: this.matchId, actionId: move.actionId, acceptedVersion: this.version },
    };
    this.receipts.set(key, { fingerprint, receipt });
    return receipt;
  }
}
