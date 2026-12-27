import type { Database } from "./db.ts";

// Reserve blocks before forwarding. Unused credit is lost on restart, never double spent.
export class VoiceBudget {
  private month = "";
  private credit = 0;
  private loading = false;
  private blocked = false;
  private db: Database;
  constructor(db: Database) {
    this.db = db;
  }
  async take(copies: number) {
    const month = new Date().toISOString().slice(0, 7);
    if (this.loading) return "wait";
    if (this.month !== month) {
      this.month = month;
      this.credit = 0;
      this.blocked = false;
    }
    // 856 base64 characters, framing and a conservative allowance per outgoing copy.
    const charge = 1536 * copies;
    if (this.blocked) return "limit";
    if (this.credit < charge) {
      this.loading = true;
      try {
        const rows = await this
          .db`insert into voice_budget(month_utc,reserved_bytes) values(${month},1000000)
          on conflict(month_utc) do update set reserved_bytes=voice_budget.reserved_bytes+1000000
          where voice_budget.reserved_bytes<=499000000 returning reserved_bytes`;
        if (!rows.length) {
          this.blocked = true;
          return "limit";
        }
        this.credit += 1000000;
      } catch {
        return "limit";
      } finally {
        this.loading = false;
      }
    }
    this.credit -= charge;
    return "ok";
  }
}
