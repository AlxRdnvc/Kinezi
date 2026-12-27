import { randomInt, randomUUID } from "node:crypto";
import { type Seat, startMatch, strongestCards, viewFor } from "@kinezi/engine";
import { STRONGEST_MS, type Ack, type State, intent, state } from "@kinezi/protocol";
import { Connections } from "./connections.ts";
import { fingerprintOf, transition } from "./transition.ts";
import { secureDeal } from "./deal.ts";

const failure = (error: Extract<Ack, { ok: false }>["error"]): Ack => ({ ok: false, error });

// All methods run synchronously to completion on one Node event loop.
// No I/O or await between checking control and committing a receipt.
export class Table extends Connections {
  readonly tableId = randomUUID();
  readonly matchId = randomUUID();
  private match = startMatch(["Cole", "Nikola", "Ana"], randomInt(3) as Seat, secureDeal());
  private blockedUntil = 0;
  private version = 0;
  private receipts = new Map<string, { fingerprint: string; receipt: Ack }>();
  project(client: string): State {
    const seat = this.clients.get(client);
    if (seat === undefined) throw Error("Unknown connection");
    const online = new Set(this.clients.values());
    const view = viewFor(this.match, this.match.players[seat]);
    if (view && performance.now() >= this.blockedUntil) delete view.strongest;
    return state.parse({
      tableId: this.tableId,
      matchId: this.matchId,
      version: this.version,
      control: this.controllers.get(seat) === client,
      online: [online.has(0), online.has(1), online.has(2)],
      view,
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
    const fingerprint = fingerprintOf(move);
    const prior = this.receipts.get(key);
    if (prior)
      return prior.fingerprint === fingerprint ? prior.receipt : failure("ACTION_ID_CONFLICT");
    if (move.expectedVersion !== this.version || move.dealId !== this.match.deal)
      return failure("STALE");
    if (performance.now() < this.blockedUntil) return failure("ILLEGAL");
    const next = transition(this.match, seat, move);
    if (!next) return failure("ILLEGAL");
    this.blockedUntil = strongestCards(next) ? performance.now() + STRONGEST_MS : 0;
    this.match = next;
    this.version++;
    const receipt: Ack = {
      ok: true,
      data: { matchId: this.matchId, actionId: move.actionId, acceptedVersion: this.version },
    };
    this.receipts.set(key, { fingerprint, receipt });
    return receipt;
  }
}
