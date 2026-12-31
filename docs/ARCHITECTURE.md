# System design

## Club interface, 2026-12-28

The table, practice and spectator screens share the same card faces, public card backs, deal progress and bottom status area. Three groups of three marks track the nine deals. The status area preserves the turn or the winning play when a spectator arrives. On the live table, players can open the scores and rules, sound controls and message history from the header. Muting all playback changes move effects and incoming voice only. Microphone transmission is controlled separately.

A completed deal holds the final public play for three seconds and locks the score dialog for another five seconds before enabling manual advance. After deal nine the automatic results dialog closes after three seconds. Scores and rematch controls remain available. The hand sort action always uses rank.

The felt shows up to three messages from the current burst. Ten seconds of inactivity clears the preview. A new message starts a fresh burst. Long text wraps and scrolls within the reserved space. Both chat dialogs follow the visual viewport. Only the quick composer moves above the software keyboard. The translucent preview occupies a reserved region, with an independent composer below the controls. The open table keeps messages received in that view in memory and merges the server's recent window by message ID on reconnect. Leaving the view discards this local history. No game state, persistent message storage or protocol changes are required.

## Hosted club override, 2026-12-27

This supersedes earlier invitation, recovery, table creation and direct-only voice requirements. The owner requested a fresh, trust-based club. POST /api/v1/login accepts only a name. NFKC normalization, whitespace cleanup and lowercasing determine the unique player lookup. The HttpOnly kinezi_name cookie contains the normalized name, with no authentication secret. Any visitor can assume any identity, including host privileges and access to that player's hand. Never restore legacy profiles into this public mode.

The lobby, roster, standings, match history and profile share a persistent connection and bottom navigation. Browser history tracks club pages, play, practice, chat and observation. Leaving the game view releases only the play connection. The lobby can reopen the same seat, and the table presence vector marks the absent avatar. The three theme controls select a device-local felt palette.

The Serbian lobby lists active tables and one virtual empty table. Selecting it creates a three-seat table and assigns the first seat to its host. A sole remaining client inherits control. Voice uses WebRTC first and supports an opt-in call with automatic or manual Socket.IO fallback for joined peers. No audio is stored. Reserve up to 500,000,000 bytes per UTC month for forwarding across restarts. The service worker activates updated assets immediately.


**2026-12-26 · Phase 4.** The engine, local UI and single-table server support in-memory and durable development games. The private club connects persistent profiles to saved tables. Target one process, one database, one origin and one implementation of the rules.

| Boundary | Responsibility |
| --- | --- |
| `packages/engine` | Pure strict TypeScript. Card arithmetic, combinations, comparison, transitions, scoring, legal moves and player views. No platform imports, framework, storage, clocks or implicit randomness. |
| `packages/protocol` | Shared Zod validation and inferred wire types from [PROTOCOL.md](PROTOCOL.md). No import of server state into web code. |
| `apps/server` | Node 24, Fastify for static assets and REST, Socket.IO on the same HTTP server. Identity, RNG adapter, table queues, database, projections, presence, bounded chat and signaling. |
| `apps/web` | React, Vite, Tailwind CSS and dnd-kit. Local controller and player-view components with engine previews. Network controller uses Socket.IO. The club includes a PWA shell. The local club supports direct WebRTC audio. |
| `tests` | Archive integrity and Playwright gameplay checks. The network suite drives three isolated clients. Put engine unit, exhaustive and property tests beside the package. |

Create each module when it first has behavior. Use the same table component and client interface with a local development controller in Phase 2 and a socket controller in Phase 3. Remove development-only paths from release builds. The local hot-seat mode must hide the hand on device handoff. Do not put the full game snapshot in the network client.

### Three-client development trial

`pnpm dev:table` builds a separate network entry point. Fastify serves only `dist/network` and listens on 127.0.0.1. Startup requires the explicit development flag and rejects production mode. The first three same-origin joins receive opaque credentials held in per-tab session storage. Reload keeps the same credential. Socket authorization binds the seat once. All first-time seats can be claimed locally, so deployment requires replacing this flow with club authentication.

A single in-memory Table serializes mutations synchronously on the Node event loop. No operation yields between checking control, validating the envelope, applying the transition and recording the receipt. Check prior receipts by seat and action ID before version freshness. Validate the original fingerprint for retries. A new accepted move increments the version once. Connection changes and explicit takeover only update the per-seat controller map. Any controller may manually advance a completed deal. A lost connection leaves its seat reserved and never triggers a game action.

Each connection gets a fresh strict projection. The client disables game submission while waiting, reconnects on transport failure and retries the same envelope after a missing acknowledgement. Only a state update changes the rendered game. Receipts, credentials and the sole match expire with the process. Adding asynchronous storage requires the explicit queue and transaction scheme below.

### Saved trial and recovery

`pnpm dev:saved` uses an isolated PostgreSQL schema on the private development socket. Drizzle applies checked-in SQL migrations. The server creates three fixture players and a single match, or restores the open match after a process restart. The stable actor is a player UUID. Only display names leave the server in a projected view. The browser retains the trial token in session storage and the database stores a digest. This does not implement club authentication.

The socket queue orders connect, control, disconnect, sync and action handling. For a move, PostgreSQL locks the match row, checks the seated actor and snapshot, compares the action fingerprint against any receipt and checks version and deal. Both storage modes call the same transition function. One transaction updates the private snapshot and version, records the accepted action and writes any three result rows. Finishing checks the 27 result rows and closes the table. A retry reconstructs the receipt using the original accepted version. A failed transaction never publishes a view. The client reconnects on processing failure.

The development repository uses row locks on the parent table for seat assignment, readiness and starting. Unique indexes protect seat occupancy and open matches even under competing requests. See [migration](../apps/server/drizzle/0000_club.sql) for implemented columns. Club identity uses the same migration history in the public schema.

### Club installation and updates

Only the club build links the manifest and registers a worker. The build hashes the worker and static files together. Installation preloads only the HTML shell, JS, CSS, manifest and icons without cookies. Root navigation maps to the public shell even for a match link. The worker never writes runtime responses. API and socket requests bypass the cache. Activation follows the normal browser lifecycle without forced reload or takeover. It removes only obsolete KINEZI shell caches.

### Club identity

`pnpm dev:club` starts a separate loopback origin on port 5194. Drizzle migration 0001 adds a preset suit and a partial unique index limiting the club to one owner. Before that owner exists, startup generates a one-hour bootstrap credential and writes an owner-only launch file outside the served directory. Registration checks bootstrap authority again under a database lock. The Vite development server excludes `.tools` from its filesystem allowlist.

The API issues random 32-byte credentials and persists SHA-256 digests for invitations, recovery and sessions. A conditional update consumes an unexpired invitation in the same transaction that inserts the normalized name and session. Name conflicts roll back the redemption. Recovery atomically replaces the code, revokes older sessions and inserts the new one. Concurrent uses of one credential result in a single success. The profile response shows the recovery code once. The frontend keeps it in component state until acknowledgement.

Member authorization checks expiry, revocation and disablement against PostgreSQL. Any active member can issue single-use club invitations and revoke their own. The API checks origin on mutations and rate-limits sensitive routes. Club sockets bind to the session cookie. Recovery revokes previous sessions and closes their connections. The club directory lists active tables and seated names. A separate membership projection contains readiness, votes and match references for the caller’s tables. The host may remove other waiting players under the same table lock used to claim a seat and start a match. A separate game socket requires a seat before receiving its private view. Commands run in per-table queues. Votes live in memory and expire on presence or match changes. The final decision closes the table and saves the abandoned snapshot in one transaction.

### Rematch lifecycle

Committing the ninth result clears all three readiness flags before closing the table. A closed table with a recent finished match and at least one unready seat can collect rematch consent. This excludes pre-feature tables whose initial ready flags stayed set. The table row lock serializes changes against the current revision. The third consent creates a new match with fresh cards and a new random initial dealer. The transaction reopens the table without changing seats or prior results. Abandonment never enables a rematch.

### Local table

The development entry point owns the full match in memory. `project` calls `viewFor` and removes the hand during handoff and after scoring. A shared device rotates the viewer to the player on turn. A completed move, Hide hand or switching to another tab conceals the cards. This is a visual handoff between trusted players. The future network client must receive only its own projection.

Practice fixes the viewer at seat zero. While no dialog is open, the controller schedules one computer move at a time and verifies the current game before applying it. Computers choose among legal plays with a simple preference for more cards and a low maximum card. Both local modes use browser randomness for the first dealer and a fresh shuffled deck. Only Next deal advances after scoring. Vite rejects a default production build until a network entry point is available.

The hand component checks the visible top and the player's cards before enabling Play. A pointer must travel seven pixels before dragging. The visible slot under the pointer determines the insertion index. Sort, keyboard reorder and pointer drag change local order only. The local storage key includes a match UUID, deal number and seat. Reconcile against the real hand on remount, keep survivors, append missing cards and ignore malformed data. A failed write keeps the order in memory. Clear keys after scoring, replacing the match and on ordinary page exit. Reload starts a new practice game.

## Domain model

Use immutable JSON-compatible values. Read `Seat` as 0, 1 or 2. Tuple indices always refer to the fixed counter-clockwise seat map. Relative to viewer `s`, render `(s+1)%3` upper right and `(s+2)%3` upper left. Rotate the view, never the underlying seats.

| Value | Representation and invariants |
| --- | --- |
| CardId | Validated integer 0–47. `4 * rankIndex + suitIndex` with zero-based [rules order](RULES.md). `floor(id/4)` gives rank index, `id%4` gives suit index. 4♥ = 0, 4♦ = 1, 4♠ = 2, 4♣ = 3, 2♣ = 47. Reject duplicates and non-integers before arithmetic. |
| Combination | Validated category, canonical card IDs and comparison key per rules. Derive size. Check equal length before comparing. Never accept strength or category from clients. |
| Match | Unique ID, three distinct player IDs, first dealer seat as an input, ordered results and a discriminated current phase. The persistence envelope adds schema version and monotonic match version. |
| Deal | Number 1–9, three hands in shuffled order, played IDs and a turn state. Derive dealer from first dealer and deal number. Derive first-lead restriction from deal 1 and no played cards. |
| Turn | `lead(turn)` or `respond(turn, top, lastPlayer, optionalPassedSeat)`. A live trick can have only zero or one unresolved pass. The visible top references played cards and is never counted twice. |
| DealResult | Deal number, winning seat and three penalties in seat order. Exactly one zero, both others 1–16. Derive subtotals, totals and minimum seats. |
| Terminal state | `betweenDeals` retains the completed deal and its result. `finished` has nine results. `abandoned` has no competitive outcome. No terminal state accepts player moves. |

Use a small random source offering a uniform index below a supplied exclusive bound. Inject it into Fisher–Yates. The server uses Node `crypto.randomInt`, tests use a seeded adapter. Deal a permutation to three hands of 16. Pass an explicit validated deal into deterministic transitions. Never publish the RNG state, deck or a seed. Restore a committed deal without shuffling again.

Implemented pure operations include `classify(ids)`, `beats(candidate, top)`, `startMatch(seats, firstDealer, deal)`, `apply(state, seat, action)`, `advanceDeal(state, deal)` and `viewFor(state, playerId)`. Return a next state or a typed rejection without mutating input. An unknown viewer gets no view. Expose preview operations to the UI using only its own cards and public constraints. Keep move enumeration out of the interaction path.

### Phase 1 data boundaries

Import `@kinezi/engine` from a workspace package. The current export is TypeScript source, suitable for the pinned Node runtime and Vite. Web previews use `classify` on the visible top and `preview(hand, selectedIds, top, mustInclude4H)`. Check turn and pending status separately. `apply` validates the actor and returns a discriminated success with `value` or a rejection with `error`. Internal state and action arrays are read-only by contract. Callers pass a fresh deal only to `startMatch` or `advanceDeal`. The explicit `abandon` transition carries no permission policy.

`viewFor` makes detached copies of the viewer's hand, player IDs, public plays and scores. It returns null for a non-participant. The future server will enrich these IDs with public profile information and attach table ID, match ID and version. It must never serialize the private match as a view.

`serialize` produces a private schema-1 snapshot. It contains seat IDs, initial dealer, prior score rows, the current deal's three starting hands, accepted actions for this deal and its phase. `restore` validates inputs and replays the current deal through `apply` to recover hands, passes and the current turn. Invalid snapshots return null. One deal is bounded by 46 successful plays and at most 90 passes because a player must go out after at most 45 cards have already left the three hands. This bounds replay work. Do not apply durable receipts again. Previous score rows are range-checked. Phase 4 must also check the database match/version envelope, seat map and previous durable results.

## State transitions

| From | Event and guard | Atomic outcome |
| --- | --- | --- |
| Waiting table | Three occupied ready seats, authorized start | Fix seats, assign first dealer input, deal, enter lead for holder of 4♥, version 0 |
| Lead | Actor on turn plays owned legal shape, includes 4♥ if required | Transfer cards to played. If hand remains, enter respond at next seat with zero passes |
| Respond | Actor on turn beats top with same size | Transfer cards, replace top and last player, clear passes. If hand remains, advance to next responder |
| Respond | First pass | Keep top, record passing seat and advance one seat |
| Respond | Second consecutive pass | Clear trick and enter lead for last successful player |
| Either play | Hand becomes empty | Override normal advance. Append result once. Enter betweenDeals on 1–8 or finished on 9 in that same transition |
| Between deals | Manual Next deal request accepted by the controller | Increment deal, rotate dealer, reset hands and played cards, previous winner leads freely |
| Active or between deals | Authorized abandonment under agreed policy | Stop, mark abandoned, exclude every deal from competition |
| Finished | Three participants consent to rematch | Create a separate match ID and fresh results, keep the table and call |

Reject all other transitions unchanged. Table occupancy and readiness precede a match. Connection and call state are orthogonal. Losing connectivity alone never changes game state. Block only when the missing actor is needed. At every transition the disjoint union of hands and played IDs is exactly 0–47. Check this on restoration along with phase, counters, ownership, seats and result consistency. Refuse malformed snapshots and alert the operator without disclosing contents.

## Accepting an action

1. Authenticate the socket, authorize the table and parse a strict, size-bounded intent. Inside a per-table serial queue recheck session, seat and controlling connection. Serialize takeover, server transitions and player actions through that same queue.
2. For that match, look up the action ID **before** testing freshness. Same actor and same canonical intent receive the original receipt. Reject reuse with different content or actor. Otherwise require current deal and expected version. Revalidate ownership and action using the engine.
3. Compute an immutable candidate. For phase 3 use an in-memory development repository. In phase 4 use one PostgreSQL transaction to update the snapshot with a version predicate, append the receipt and action, and insert any deal result and terminal status. Require exactly one updated row. On conflict, roll back, reload, recheck the receipt and resync. An uncertain commit requires recovery by ID before retry.
4. Only after commit replace the in-memory state, acknowledge the actor and emit separately constructed player views. On failure discard the candidate. A crash after commit but before delivery is resolved by the durable receipt and full resync. Never derive a new action from a timeout.
5. Reload active matches from validated snapshots at restart or first authorized access. Rebuild live presence and controller bindings from connections. Never reapply the already committed log on top of a snapshot.

## Minimal PostgreSQL proposal

Use Drizzle migrations in version control. IDs are server UUIDs except client request IDs. Use UTC timestamps, foreign keys and database uniqueness, including under concurrent requests. Keep access server-only.

| Relation | Key fields and constraints |
| --- | --- |
| players | id PK, display name, unique normalized name, avatar/color, role, protected recovery digest, created/disabled time |
| sessions | id PK, player FK, unique token digest, expires/revoked times, index by player |
| invitations | id PK, unique token digest, kind club or table, optional table FK required only for table kind, creator, expiry, revocation, optional use limit and count. Redeem atomically |
| tables | id PK, host FK, create request ID unique per host, lifecycle, revision, creation time. Lock during seat and start changes |
| table_seats | primary key (table, seat), seat 0–2, player FK, unique (table, player), ready flag. Freeze seats for live match |
| matches | id PK, table FK, unique start request ID per table, status, nonnegative version, snapshot schema, private JSONB snapshot, start/close time. Partial unique index for one unfinished match per table |
| match_actions | primary key (match, actionId), unique (match, resultingVersion), actor FK or server, deal, canonical intent, receipt, timestamp. Keep no separate hand copies |
| deal_results | primary key (match, deal, player), seat, points 0–16, unique (match, deal, seat), deal 1–9. Write all three rows together. A zero identifies the winner |

The historical player IDs in results survive changes to table seating. Enforce three rows with exactly one winner per deal and nine complete deals on finish in the transaction. Query only finished matches for history and statistics. No separate leaderboard counters, chat tables or event replay dependency.

**Retention proposal.** Keep all receipts for unfinished matches. Prune closed action details and private hand data after 30 days, preserving result rows and non-sensitive match metadata. For older terminal IDs return closed status, never accept a new mutation. Bound in-memory chat by channel and discard after session closure or restart. Run cleanup opportunistically or during maintenance. Avoid polling a sleeping database.

**Recovery proposal.** Before migrations and after active play days, make an encrypted logical backup to owner-controlled storage outside the service. Restrict access, rotate a proposed seven daily copies, and exclude dumps and secrets from Git. Restore into isolated Postgres, invalidate restored sessions and outstanding bearer links, verify migrations, constraints, totals and a resumed deal before switching. Normal service restart targets the last committed move. Database loss can lose changes since the last successful backup. Test and document the runbook in Phase 8.

## Communication and operation

Chat and call membership live in the server process. Each player can join one table call from one authenticated lobby socket. The server checks the active seat and forwards signaling only within that call. WebRTC connects each browser directly to its two peers. The lower player UUID initiates offers and up to two ICE restarts. Browser audio analysis drives the speaking indicator. Remote tracks play through per-peer audio elements with a Web Audio fallback when autoplay is blocked. Owner-approved Cloudflare STUN helps discover public addresses. No audio is recorded or relayed. Direct peers may learn network addresses.

Leaving the call, opening the profile, switching tables, leaving the page or disconnecting the lobby socket releases media. The lobby socket stays connected during a rematch. A failed call does not block card play. Cross-network trials and any relay require separate verification. No TURN credentials are issued.

Prefer a single Render Free service with same-region Neon Free where available. Measure rather than assume cross-Atlantic latency. Use modest pooled connections, no keep-awake traffic, static asset caching and short per-player views. Avoid running two live writers during a deploy. [DECISIONS.md](DECISIONS.md) records cost assumptions and limitations. Create deployment documentation when that work starts.
