import type { Seat } from "@kinezi/engine";
export class Connections {
  protected clients = new Map<string, Seat>();
  protected controllers = new Map<Seat, string>();

  has(client: string) {
    return this.clients.has(client);
  }
  controls(client: string) {
    const seat = this.clients.get(client);
    return seat !== undefined && this.controllers.get(seat) === client;
  }
  connect(client: string, seat: Seat) {
    this.clients.set(client, seat);
    if (!this.controllers.has(seat)) this.controllers.set(seat, client);
  }
  disconnect(client: string) {
    const seat = this.clients.get(client);
    this.clients.delete(client);
    if (seat !== undefined && this.controllers.get(seat) === client) {
      this.controllers.delete(seat);
      const remaining = [...this.clients].filter(([, s]) => s === seat);
      if (remaining.length === 1 && remaining[0]) this.controllers.set(seat, remaining[0][0]);
    }
  }
  take(client: string) {
    const seat = this.clients.get(client);
    if (seat !== undefined) this.controllers.set(seat, client);
  }
}
