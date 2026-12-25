# System design

**Planned architecture, 2026-12-25.** Only workspace tooling and the engine package manifest exist in Phase 0. Target one process, one database, one origin and one implementation of the rules.

| Boundary | Responsibility |
| --- | --- |
| `packages/engine` | Pure strict TypeScript. Card arithmetic, combinations, comparison, transitions, scoring, legal moves and player views. No platform imports, framework, storage, clocks or implicit randomness. |
| `packages/protocol` | Shared Zod validation and inferred wire types from [PROTOCOL.md](PROTOCOL.md). No import of server state into web code. |
| `apps/server` | Node 24, Fastify for static assets and REST, Socket.IO on the same HTTP server. Identity, RNG adapter, table queues, database, projections, presence, bounded chat and signaling. |
| `apps/web` | React, Vite, Tailwind CSS and dnd-kit. Reducers for local state, engine previews, server views, PWA and lazy WebRTC module. |
| `tests` | Archive integrity now. Integration and browser tests later. Put engine unit, exhaustive and property tests beside the package. |

Create each module when it first has behavior. Use the same table component and client interface with a local development controller in Phase 2 and a socket controller in Phase 3. Remove development-only paths from release builds. The local hot-seat mode must hide the hand on device handoff. Do not put the full game snapshot in the network client.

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

Suggested pure operations are `classify(ids)`, `beats(candidate, top)`, `startMatch(seats, firstDealer, deal)`, `apply(state, seat, action)`, `advanceDeal(state, deal)` and `viewFor(state, playerId)`. Return a next state or a typed rejection without mutating input. An unknown viewer gets no view. Expose preview operations to the UI using only its own cards and public constraints. Keep move enumeration out of the interaction path.

## State transitions

| From | Event and guard | Atomic outcome |
| --- | --- | --- |
| Waiting table | Three occupied ready seats, authorized start | Fix seats, assign first dealer input, deal, enter lead for holder of 4♥, version 0 |
| Lead | Actor on turn plays owned legal shape, includes 4♥ if required | Transfer cards to played. If hand remains, enter respond at next seat with zero passes |
| Respond | Actor on turn beats top with same size | Transfer cards, replace top and last player, clear passes. If hand remains, advance to next responder |
| Respond | First pass | Keep top, record passing seat and advance one seat |
| Respond | Second consecutive pass | Clear trick and enter lead for last successful player |
| Either play | Hand becomes empty | Override normal advance. Append result once. Enter betweenDeals on 1–8 or finished on 9 in that same transition |
| Between deals | Authorized server advances under agreed policy | Increment deal, rotate dealer, reset hands and played cards, previous winner leads freely |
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

Keep chat and presence in this single process. Two WebRTC peers per participant at most, one per remote player. Use deterministic polite/impolite roles for negotiation, queue early ICE candidates, renegotiate or restart ICE on network change and dispose tracks and peer connections on leave. A server endpoint issues short-lived TURN credentials only to authorized participants. Keep long-lived keys server-side. No recording. A relay outage can disable some calls without affecting cards.

Prefer a single Render Free service with same-region Neon Free where available. Measure rather than assume cross-Atlantic latency. Use modest pooled connections, no keep-awake traffic, static asset caching and short per-player views. Avoid running two live writers during a deploy. [DECISIONS.md](DECISIONS.md) records cost assumptions and limitations. Create deployment documentation when that work starts.
