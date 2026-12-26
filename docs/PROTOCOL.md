# Private club protocol v1

**Phase 3 development subset.** [Executable schemas](../packages/protocol/src/index.ts) cover the loopback trial. The remaining sections specify the planned club protocol.

- `POST /dev/join` assigns the next of three temporary seats. The response contains protocol 1 and a random UUID token. Socket.IO uses WebSocket transport with that response as its auth object. Host and origin must match the local trial. The server maps the token to a fixed seat.
- On connect, successful action, presence change or takeover, the server sends each socket `table:state` with tableId, matchId, version, control, three online flags and the individual engine view. Development players are display names. Sync accepts only tableId. Control also requires takeOver set to true. Both reply with state events.
- `game:act` accepts the envelope below plus a third action type `next` for manual advancement. The first valid request advances the version. A stale competing request receives STALE. Responses are an accepted receipt or a safe error code. The client requests sync and retries a missing receipt after 2.5 seconds. It never changes the action ID or expected version on retry.

The saved development variant on port 5192 uses the same messages. The server restores its open match from PostgreSQL. A replay after a server restart returns the original receipt and the current private projection. Development credentials remain scoped to the original browser tab and origin.

## Target club protocol

Implement remaining messages as strict Zod schemas with inferred TypeScript in `packages/protocol`. REST uses JSON under `/api/v1`. Socket.IO uses same-origin `/socket.io` with `auth.protocol = 1` and the session cookie. Use secure transport in production, verify the exact origin on socket handshakes and mutating HTTP requests, and reject incompatible protocol versions. Every response carrying personal or live data uses `Cache-Control: no-store`.

## Wire vocabulary

Untrusted input must pass runtime validation. Reject unknown fields, coercion, oversized strings or collections, invalid UUIDs, unsafe integers and duplicate card IDs. IDs are opaque UUID strings. `Time` is an ISO 8601 UTC timestamp. `Deal` is 1–9. Versions and revisions are nonnegative safe integers. Tuples follow fixed seat order. Contents below define contracts, not executable source.

```ts
type Id = string
type Time = string
type Seat = 0 | 1 | 2
type Deal = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type CardId = number // integer 0..47
type Three<T> = [T, T, T]
type Player = { id: Id, name: string, avatar: string | null }
type SeatInfo = { player: Player, ready: boolean }
type Summary = { id: Id, host: Player, occupied: number, status: "waiting" | "playing" | "closed" }
type Table = Summary & { revision: number, seats: Three<SeatInfo | null>, matchId: Id | null }
type Score = { deal: Deal, points: Three<number> }
type Result = { matchId: Id, players: Three<Player>, scores: Score[], totals: Three<number>,
                lowest: Seat[], finishedAt: Time }
type Stats = { player: Player, matches: number, wins: number, draws: number,
               winPercent: number | null, dealsWon: number, averagePenalty: number | null }
type Lobby = { online: Player[], tables: Summary[], resumable: Id[], recent: Result[] }
type Top = { seat: Seat, cardIds: CardId[],
             kind: "single" | "pair" | "triple" | "poker" | "kenta" | "full" | "flush" }
type View = {
  tableId: Id, matchId: Id, version: number, deal: Deal, dealer: Seat,
  phase: "lead" | "respond" | "betweenDeals" | "finished" | "abandoned",
  players: Three<Player>, self: Seat, hand: CardId[], counts: Three<number>,
  turn: Seat | null, top: Top | null, passed: Seat | null, mustInclude4H: boolean,
  scores: Score[], totals: Three<number>, lowest: Seat[] | null
}
type Base = { tableId: Id, matchId: Id, dealId: Deal, actionId: Id, expectedVersion: number }
type Intent = Base & ({ type: "play", cardIds: CardId[] } | { type: "pass" })
type Receipt = { matchId: Id, actionId: Id, acceptedVersion: number }
type Ack<T> = { ok: true, data: T } | { ok: false, error: { code: string, retryable: boolean } }
```

`dealId` is the deal number within `matchId`. `play` carries 1–5 distinct IDs. A pass has no card field. Actor, hand ownership, scores, category, next turn, randomness and timestamps always come from the server. Match IDs change on rematch. `lowest` contains every minimum seat only at completion. `turn` is null outside an active trick. `passed` identifies the single unresolved pass. `top` exposes only public played cards. A view contains exactly one hand, built by an allowlist for its authenticated viewer. Never spread a snapshot into a payload. Limit counts and scores to legal ranges. Exclude private data from diagnostic messages and traces.

## REST

Use `Ack<T>` for bodies with the following success data. Failures use appropriate 400, 401, 403, 404, 409, 422, 429 or 503 statuses and safe codes. Restricted resources must not be enumerable. Unauthenticated access is limited to entry and recovery. Never send a secret in a URL path or query.

| Route | Body or query | Success data and restrictions |
| --- | --- | --- |
| POST /profiles | `{invite, name, avatar?}` | `{player:Player, recoveryCode:string}` and a new session cookie. Redeem a club invite atomically |
| POST /sessions/recover | `{recoveryCode}` | Same success shape, rotate credential, invalidate old sessions and sockets |
| DELETE /sessions/current | None | `{revoked:true}`, clear cookie and disconnect that session |
| GET /me | None | `{player:Player, resumable:Id[]}`, IDs refer to tables |
| POST /invitations | `{kind:"club"}` or `{kind:"table", tableId}` | `{id:Id, token:string, expiresAt:Time}`, owner for club or authorized host for table |
| DELETE /invitations/:id | None | `{revoked:true}`, issuer or club owner |
| GET /lobby | None | `Lobby` with only permitted summaries |
| POST /tables | `{requestId:Id}` | `Table` with caller seated as host |
| POST /tables/:id/join | `{requestId:Id, token:string}` | `Table`, valid club session plus table invitation, reject full or started table except existing member resuming |
| DELETE /tables/:id/seat | None | `{left:true}`, waiting table only. Active departures retain the seat |
| GET /leaderboard | None | `Stats[]` for club members |
| GET /players/:id | None | `{stats:Stats, recent:Result[]}` within club privacy rules |
| POST /tables/:id/ice | None | `{iceServers:RTCIceServer[], expiresAt:Time}` for call members only. No permanent key |

Normalize and uniquely reserve names on the server. Proposed limits are 2–24 Unicode characters after normalization with preset avatar IDs. Use high-entropy random bearer values and protected server digests. Set a persistent HttpOnly, SameSite=Lax, Path=/ cookie with Secure in production. Use a fragment for shared tokens, strip it immediately before other navigation, send only in request bodies and suppress referrers. Redact cookies, bodies, query data, signaling and credentials from logs. Rate-limit profile, recovery, invite and join requests. Reuse table request IDs on retry and enforce uniqueness per creator. Joining an occupied seat already held by the same actor is idempotent.

## Socket events

Clients use acknowledgements with a timeout. `T` below means `Ack<T>`. All actions require a valid session and the appropriate current membership. `table:control` explicitly changes the controlling socket. No client-supplied actor ID. Read-only sibling tabs cannot mutate the game.

| Client event | Data | Success T |
| --- | --- | --- |
| `lobby:subscribe` | `{}` | `Lobby` |
| `table:sync` | `{tableId, knownMatchId?, knownVersion?}` | `{table:Table, view:View or null, control:boolean}` |
| `table:control` | `{tableId, takeOver:true}` | Same sync shape. Notify displaced socket, invalidate its authority immediately |
| `table:ready` | `{tableId, revision, ready:boolean}` | `Table` |
| `table:start` | `{tableId, revision, requestId}` | `{matchId:Id}`, one start per ready table revision |
| `game:act` | `Intent` | `Receipt` |
| `table:rematch` | `{tableId, matchId, revision, ready:boolean}` | `Table`, start fresh only after three consents |
| `chat:sync` | `{channel:Channel}` | `Message[]` bounded |
| `chat:send` | `{channel:Channel, text:string, clientId:Id}` | `Message` |
| `voice:join` / `voice:leave` | `{tableId}` | `VoiceMember[]` |
| `voice:status` | `{tableId, muted:boolean, deafened:boolean}` | `VoiceMember[]` |
| `voice:signal` | `{tableId, to:Id, signal:Signal}` | `{forwarded:true}`, authenticated source, specific active peer only |

```ts
type Channel = { kind: "lobby" } | { kind: "table", tableId: Id }
type Message = { id: Id, channel: Channel, author: Player, text: string, sentAt: Time }
type VoiceMember = { playerId: Id, muted: boolean, deafened: boolean }
type Signal = { description: RTCSessionDescriptionInit } | { candidate: RTCIceCandidateInit | null }
```

Use bounded JSON equivalents of WebRTC types in the shared package, limited to offers, answers and ICE. Do not require browser globals at runtime. Validate signaling recipient, channel, sizes and rates. Calculate speaker activity locally. Chat is plain text with a proposed 500-character limit and last 50 messages per channel. Chat is isolated by channel, rate-limited and never interpreted as HTML.

| Server event | Delivery |
| --- | --- |
| `lobby:state` | Updated filtered `Lobby` to subscribed club members |
| `table:state` | `Table` to table members on membership or readiness changes |
| `table:presence` | `{tableId, connected:Three<boolean>}` to members independently of game version |
| `table:control` | `{tableId, control:boolean}` to each affected socket |
| `game:view` | Individual `View` after commit, never room-wide |
| `chat:message` | `Message` to eligible channel members only |
| `voice:members` | `{tableId, members:VoiceMember[]}` to table members |
| `voice:signal` | `{tableId, from:Id, signal:Signal}` to designated call participant only |
| `session:revoked` | `{}` followed by disconnection |

## Retry, recovery and errors

- Start each match at version 0. Increment once for each accepted game transition, including server deal advancement. The final play includes scoring. Rejects and replays never increment. Lobby, table readiness, control, presence, chat and voice use separate state.
- While one move is pending, prevent double submission. On acknowledgement loss, sync and retry the exact original envelope with the same ID if unresolved. Authorize first, then check durable receipts before freshness. Compare canonical card sets without recording display order. A duplicate returns the first receipt. A mismatched reuse returns `ACTION_ID_CONFLICT`. Never silently assign an old move a new expected version.
- For example, a play expecting 7 commits as 8. The receipt is lost and another action advances to 9. Retrying the original action receives receipt 8, the current sync remains 9. Never apply a receipt as a view.
- Ignore stale views or old match IDs. Bind a new match only from authoritative table state or sync. A gap, restart, reconnect or uncertain outcome triggers full personalized sync. Keep an existing controller until release, disconnection or explicit takeover. When no controller remains, bind the first authorized returning connection atomically. Resync private order only from local storage. Stop sending on revocation.
- Stable errors include `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_CONTROLLER`, `TABLE_FULL`, `NOT_READY`, `INVALID_INPUT`, `RATE_LIMITED`, `UNSUPPORTED_PROTOCOL`, `STALE_MATCH`, `STALE_DEAL`, `STALE_VERSION`, `ACTION_ID_CONFLICT`, `NOT_YOUR_TURN`, `INVALID_CARD`, `DUPLICATE_CARDS`, `CARD_NOT_IN_HAND`, `INVALID_COMBINATION`, `MUST_INCLUDE_4H`, `WRONG_SIZE`, `DOES_NOT_BEAT`, `LEADER_CANNOT_PASS`, `DEAL_NOT_ACTIVE`, `MATCH_FINISHED` and `TEMPORARILY_UNAVAILABLE`. Only transient failures are retryable with backoff. Return codes without echoing private input or naming another card owner.
- Recheck live schema versions and capabilities before enabling a client after a protocol change. Never force a mid-match reload. Next deal requires a manual request between deals. The development table allows any controller to request it at the current version. Abandonment permissions remain open. Clients cannot directly create deals or declare outcomes.
