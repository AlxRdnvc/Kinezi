# Private club protocol v1

The wire value `flush` denotes a straight flush only. The five ranks must form a legal run.

## Profile photos and client feedback

Signed-in clients PUT exactly 160 × 160 RGBA pixels to /api/v1/photo or DELETE the same resource. The server stores a generated PNG without original file metadata. GET /api/v1/photo/:id serves the current image to club members. Optional photo IDs in member records and the seat-ordered photos tuple in player views reference the image. Name-only access also allows impersonation for photo changes.

Cues follow accepted versions. The local 15-second turn reminder never submits a move. Quick replies use the same channel, limits and client IDs for retries as typed messages. A check marks server acceptance only. Voice clients retry suspended output on user interaction and use the existing limited relay if direct inbound packets stall.

## Unbeatable plays

The optional view.strongest contains the last publicly unbeatable play of up to five cards during a three-second hold. The view already has a free lead with top null. The server records one or two forced passes in the deal replay within the same accepted command, receipt and version. The last receipt timestamp enforces the hold even after restart. Duplicate commands still return their original receipt. Clients lock play and show the public cards before clearing the pile. The persistent table composer uses the existing chat events and shares its draft with the history dialog.

## Hosted club override, 2026-12-27

This supersedes earlier invitation, recovery, table creation and direct-only voice requirements. The owner requested a fresh, trust-based club. POST /api/v1/login accepts only a name. NFKC normalization, whitespace cleanup and lowercasing determine the unique player lookup. The HttpOnly kinezi_name cookie expires after 365 days, refreshed on login and successful GET /api/v1/me. Logout clears it. The cookie contains the normalized name, with no authentication secret. Any visitor can assume any identity, including host privileges and access to that player's hand. Never restore legacy profiles into this public mode.

The Serbian lobby lists active tables and one virtual empty table. Selecting it creates a three-seat table and assigns the first seat to its host. A sole remaining client inherits control. Voice uses WebRTC first and supports an opt-in call with automatic or manual Socket.IO fallback for joined peers. No audio is stored. Reserve up to 500,000,000 bytes per UTC month for forwarding across restarts. The service worker activates updated assets immediately.


**Phase 3 development subset.** [Executable schemas](../packages/protocol/src/index.ts) cover the loopback trial. The implemented club routes and sockets below precede the longer-term design.

- `POST /dev/join` assigns the next of three temporary seats. The response contains protocol 1 and a random UUID token. Socket.IO uses WebSocket transport with that response as its auth object. Host and origin must match the local trial. The server maps the token to a fixed seat.
- On connect, successful action, presence change or takeover, the server sends each socket `table:state` with tableId, matchId, version, control, three online flags and the individual engine view. Development players are display names. Sync accepts only tableId. Control also requires takeOver set to true. Both reply with state events.
- `game:act` accepts the envelope below plus a third action type `next` for manual advancement. The first valid request advances the version. A stale competing request receives STALE. Responses are an accepted receipt or a safe error code. The client requests sync and retries a missing receipt after 2.5 seconds. It never changes the action ID or expected version on retry.

The saved development variant on port 5192 uses the same messages. The server restores its open match from PostgreSQL. A replay after a server restart returns the original receipt and the current private projection. Development credentials remain scoped to the original browser tab and origin.

## Implemented club identity routes

The standalone club uses the `/api/v1` prefix. [Identity schemas](../packages/protocol/src/identity.ts) validate input and public response data. The club entry point sends one of the following successful payloads inside `{ok:true,data}`.

| Request | Result |
| --- | --- |
| POST /profiles | `{player,recoveryCode}` plus a session cookie. Requires an unused club invite, name and optional suit. |
| POST /sessions/recover | Same response with a replacement code. Revokes all older sessions for that player. |
| GET /me | `{player,invitations}`. A player has id, name, nullable avatar and owner flag. Members receive only their own active invitation IDs and expiration times. |
| DELETE /sessions/current | `{revoked:true}`. Also expires the browser cookie. |
| POST /invitations | `{id,token,expiresAt}`. Any active member, club kind only. The token is returned once. |
| DELETE /invitations/:id | `{revoked:true}`. Idempotent revocation scoped to the issuing member. |

The club client strips the invitation fragment before fetching account data. API responses use no-store. Sessions last 30 days with HttpOnly and SameSite=Lax. Local HTTP on 127.0.0.1 restricts the path to `/api/v1`. HTTPS configuration sets Secure and Path=/. Errors use INVALID, DENIED, UNAUTHORIZED, CONFLICT, LIMIT or UNAVAILABLE. A limited route allows ten attempts per source IP per minute per server process.
## Completed matches

Authenticated `GET /api/v1/history` returns `{ok:true,data}` with up to 20 entries validated by `matchHistory`, newest first. Every authenticated club player can page through all completed matches, including family games. Pass the last match ID as `?before=<uuid>` to read the next page in descending completion time and ID order. Each record contains a match ID, completion time, three display names in seat order, nine score rows, totals and all seats tied for the lowest total. The server reads completed score rows only. A missing or invalid session receives HTTP 401.

## Custom table messages

Authenticated GET and PUT at `/api/v1/shortcuts` read and replace only the current profile's preferences. The payload is null or an enabled flag and three messages of up to 40 UTF-16 units each. The optional `quick:true` flag on table messages requests a temporary speech bubble. These messages share normal channel limits, author verification and scrollback. Practice previews stay local.

## Club standings

Authenticated `GET /api/v1/standings` returns `{ok:true,data,familyAccess}` with one row per player with completed matches in the selected group. General is the default. Only current family members can request `?group=radanovici`. Other authenticated names receive HTTP 403. Access relies on the club’s name-only login. All three seats must belong to the current server membership list for a match to count exclusively towards the family group. Mixed tables count exclusively towards General. Fields are rank, name, photo, self, matches, wins, draws, seconds, thirds, deals (deals won) and penalties. Only the current player's row has self set to true. Match positions use competition ranking. Shared first places remain draws in the ledger. Rank by first-place rate (wins plus draws divided by matches) descending, then average penalties ascending. Position average weights first, second and third places by 1, 2 and 3. Average stars divides won deals by matches. Ranking uses all completed matches in that group, independent of the history limit. A missing or invalid session receives HTTP 401.

Authenticated `GET /api/v1/players` lists enabled profiles with id, name and photo. Only Cole gets the family flag. The client merges live lobby presence by id. Only Cole may send `PUT /api/v1/family` with `{id,family}` for another enabled player. Membership changes reclassify historical results on the next standings request. Migration 0004 seeds existing Cole, Sara and Cyrillic Radan profiles. Cole always joins as administrator on first registration.

Cole can call `DELETE /api/v1/players/:id` for another enabled profile. Waiting seats, active matches and the rematch window return 409. The server disables and anonymizes the profile, clears the photo and shortcuts, disconnects its sockets and releases the name. A later registration receives a new ID. Historical results retain the original seat ID and group flag but disabled players are excluded from rankings.

The lobby unread indicator uses a local last-read message ID per player and device. It counts other authors in the current 50-message window. No message text is stored in the read marker.

## Implemented club sockets

The club heartbeat runs every five seconds with a seven-second timeout. Losing the table connection marks the seat offline even when the lobby socket survives. The player requests a fresh personalized state on return to the foreground. After two unanswered move attempts, reconnect and retry the same action ID. Presence updates at the same version preserve move eligibility. Control and the expected version remain mandatory.

The [club schemas](../packages/protocol/src/lobby.ts) use the session cookie on same-origin `/api/v1/socket.io`. Connect with `{protocol:1}` for the lobby. Keep this socket open while playing. Add `tableId` on a second connection for a seated player. The table uses the development game events and receipt semantics described above.

- A nonmember of a playing table may connect with `{protocol:1,tableId,observe:true}`. Observers receive `table:observe` with public state only, excluding hand, self and control. They share table chat without control, game actions or voice. Seated clients receive `table:watching` with the arriving name.
- `club:tables` sends authenticated lobby connections an array of waiting and playing tables. Each row contains the table ID, status, current deal, cumulative totals and online seated display names and nullable photo IDs in seat order, online host first. No closed tables or match IDs appear in this directory.
- `sit` takes a table ID. Any active club member can claim the first available seat while waiting. Repeated requests from a seated player return their existing seat. `remove` takes table ID, target player ID and current revision. Only the host can free another seat before start. The affected member receives `club:removed` with the table ID. This frees a seat without banning the member.
- `club:lobby` contains online names, IDs and optional photo references plus the caller's waiting, playing and rematch-eligible finished tables with seats, readiness, revision, match version and votes. No hands are included.
- `club:command` takes a discriminated object with a `type` field. The acknowledgement is `{ok:true,data}` or `{ok:false}`. Create takes a request ID. All other commands take a table ID.
- One active table per player, including a pending rematch. Lock the player row before creating or claiming a seat. Explicit host departure closes a waiting table. Loss of the final connection releases a waiting seat and promotes the next player if needed. The last departure closes it. Waiting reservations expire on service restart.
- `ready` sets the caller’s checkbox. When three online seats are ready, the server starts a five-second timer and sends remaining milliseconds in the optional countdown field. Unchecking cancels the timer. The table queue rechecks presence and the transaction verifies the waiting revision and all three ready seats at expiry. Clients observing the transition enter play automatically. The separate host start command is disabled.
- Finished rows carry remaining milliseconds from the database clock. Clients count down locally and on visibility changes. Expiry excludes closed tables from discovery and commands without deleting match records. Avatar presets use the same pixel API as uploaded photos.
- `depart` requires the table ID and current match ID. A seated member can dismiss the finished offer for everyone or explicitly abandon an active game. The latter requires a confirmation in the UI. An empty game disappears immediately from discovery and is abandoned after 30 seconds without a returning participant. Individual disconnected players retain their private game access.
- `rematch` requires tableId, the finished matchId, current table revision and a boolean ready flag. Only the latest finished match at a closed table is eligible for 60 seconds from closed_at. Each change increments the table revision. A third consent starts a new match in the same transaction. Previous match receipts stay scoped to their original IDs.
- `vote` includes match ID, version, absent player ID and a confirmation boolean. False withdraws a vote. Count each member once across tabs. Exactly two distinct seated members must agree with the third offline across all club connections. A seated player's presence change, a successful move or process restart clears pending votes. After commit, `club:abandoned` identifies the table to member lobbies and `club:closed` closes the game view.

## Target club protocol

Implement remaining messages as strict Zod schemas with inferred TypeScript in `packages/protocol`. REST uses JSON under `/api/v1`. Socket.IO uses same-origin `/api/v1/socket.io` with `auth.protocol = 1` and the session cookie. Use secure transport in production, verify the exact origin on socket handshakes and mutating HTTP requests, and reject incompatible protocol versions. Every response carrying personal or live data uses `Cache-Control: no-store`.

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
| POST /invitations | `{kind:"club"}` or `{kind:"table", tableId}` | `{id:Id, token:string, expiresAt:Time}`, member for club or authorized host for table |
| DELETE /invitations/:id | None | `{revoked:true}`, issuer only |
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
| `chat:sync` | None | `Message[]` bounded |
| `chat:send` | `{text:string, clientId:Id}` | Boolean acknowledgement |
| `voice:join` | `{tableId}` | Boolean acknowledgement after checking the current session and active seat |
| `voice:leave` | None | The server removes this socket from its call |
| `voice:status` | `{muted:boolean, deafened:boolean}` | Updates the roster |
| `voice:signal` | `{to:Id, signal:Signal}` | Forward only to a different active participant of the same table |

```ts
type Channel = { kind: "lobby" } | { kind: "table", tableId: Id }
type Message = { id: Id, author: { id: Id, name: string }, text: string, sentAt: Time }
type VoiceMember = { id: Id, name: string, muted: boolean, deafened: boolean }
type Signal = { type: "offer" | "answer", sdp: string } | { candidate: string, sdpMid: string | null, sdpMLineIndex: number | null, usernameFragment?: string | null }
```

The authenticated lobby socket carries a single call per player. The server derives the sender and table from its live call map. Abandonment emits `voice:end`. Signaling has a separate allowance of 120 frames per minute per socket.

Use bounded JSON equivalents of WebRTC types in the shared package, limited to offers, answers and ICE. Do not require browser globals at runtime. Validate signaling recipient, channel, sizes and rates. Calculate speaker activity locally. The authenticated socket determines the chat channel and author. The server accepts up to 500 UTF-16 code units and keeps the last 50 messages per channel in memory for up to 64 recent channels. Six new messages per member per ten seconds are allowed across connections. An exact retry with the same client ID and author is acknowledged once more without rebroadcast while retained. Chat is isolated by channel, rate-limited and never interpreted as HTML.

| Server event | Delivery |
| --- | --- |
| `lobby:state` | Updated filtered `Lobby` to subscribed club members |
| `table:state` | `Table` to table members on membership or readiness changes |
| `table:presence` | `{tableId, connected:Three<boolean>}` to members independently of game version |
| `table:control` | `{tableId, control:boolean}` to each affected socket |
| `game:view` | Individual `View` after commit, never room-wide |
| `chat:message` | `Message` to eligible channel members only |
| `voice:members` | `VoiceMember[]` to call participants |
| `voice:signal` | `{from:Id, signal:Signal}` to designated call participant only |
| `session:revoked` | `{}` followed by disconnection |

## Retry, recovery and errors

- Start each match at version 0. Increment once for each accepted game transition, including server deal advancement. The final play includes scoring. Rejects and replays never increment. Lobby, table readiness, control, presence, chat and voice use separate state.
- While one move is pending, prevent double submission. On acknowledgement loss, sync and retry the exact original envelope with the same ID if unresolved. Authorize first, then check durable receipts before freshness. Compare canonical card sets without recording display order. A duplicate returns the first receipt. A mismatched reuse returns `ACTION_ID_CONFLICT`. Never silently assign an old move a new expected version.
- For example, a play expecting 7 commits as 8. The receipt is lost and another action advances to 9. Retrying the original action receives receipt 8, the current sync remains 9. Never apply a receipt as a view.
- Ignore stale views or old match IDs. Bind a new match only from authoritative table state or sync. A gap, restart, reconnect or uncertain outcome triggers full personalized sync. Keep an existing controller until release, disconnection or explicit takeover. When no controller remains, bind the first authorized returning connection atomically. Resync private order only from local storage. Stop sending on revocation.
- Stable errors include `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_CONTROLLER`, `TABLE_FULL`, `NOT_READY`, `INVALID_INPUT`, `RATE_LIMITED`, `UNSUPPORTED_PROTOCOL`, `STALE_MATCH`, `STALE_DEAL`, `STALE_VERSION`, `ACTION_ID_CONFLICT`, `NOT_YOUR_TURN`, `INVALID_CARD`, `DUPLICATE_CARDS`, `CARD_NOT_IN_HAND`, `INVALID_COMBINATION`, `MUST_INCLUDE_4H`, `WRONG_SIZE`, `DOES_NOT_BEAT`, `LEADER_CANNOT_PASS`, `DEAL_NOT_ACTIVE`, `MATCH_FINISHED` and `TEMPORARILY_UNAVAILABLE`. Only transient failures are retryable with backoff. Return codes without echoing private input or naming another card owner.
- Recheck live schema versions and capabilities before enabling a client after a protocol change. Never force a mid-match reload. Next deal requires a manual request between deals. The development table allows any controller to request it at the current version. The club uses the two-player vote described above. Clients cannot directly create deals or declare outcomes.
