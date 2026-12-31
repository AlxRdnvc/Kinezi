# Decisions and open questions

## Unbeatable trick, 2026-12-27

Use only the public pool of unplayed cards. If a stronger combination could be distributed across seats, require responses to avoid disclosing the actual distribution. Five-card plays require normal responses from players with at least five cards. The owner extended automatic passes to all sizes when the responding player holds too few cards. Empty hands take precedence and retain the final-play delay.

## Five-card correction, 2026-12-27

The owner excluded plain flushes. Both runs use the existing seven sequences through ace. Preserve category order and the existing network identifier for straight flushes.

## Hosted club override, 2026-12-27

This supersedes earlier invitation, recovery, table creation and direct-only voice requirements. The owner requested a fresh, trust-based club. POST /api/v1/login accepts only a name. NFKC normalization, whitespace cleanup and lowercasing determine the unique player lookup. The HttpOnly kinezi_name cookie contains the normalized name, with no authentication secret. Any visitor can assume any identity, including host privileges and access to that player's hand. Never restore legacy profiles into this public mode.

The Serbian lobby lists active tables and one virtual empty table. Selecting it creates a three-seat table and assigns the first seat to its host. A sole remaining client inherits control. Voice uses WebRTC first and supports an opt-in call with automatic or manual Socket.IO fallback for joined peers. No audio is stored. Reserve up to 500,000,000 bytes per UTC month for forwarding across restarts. The service worker activates updated assets immediately.


Initial review dated **2026-12-25**. Local table update dated **2026-12-26**. Status refers to the decision. See [PLAN.md](../PLAN.md) for implementation status.

## Source review and accepted scope

| Source | Status | What carries forward |
| --- | --- | --- |
| [GeneralIdea.txt](original/GeneralIdea.txt) | Superseded in part | Keep local hand control, server authority and rigorous validation. Retire Python/FastAPI, a separate simulator stack, a VPS and capacity assumptions for 30–40 users. |
| [Owner answers](original/Odgovori%20na%20neka%20pitanja.txt) | Confirmed | Include 4♥ in the first play of deal one. The last winner opens later deals. Equal minimum totals draw. Two disjoint triples of the same rank are impossible. |
| [Historical specification](original/PROJECT_SPEC.md) | Section 2 confirmed | Preserve play and counter-clockwise rotation. Drop password accounts and automatic full-table pauses. Chat and voice are now in scope. See Q3 for the two-player abandonment decision. |
| [Old plan](original/plan.md) | Replaced for development | Replace roughly 160 small tasks, repeated logs, automatic commits, pushes and tags, mandatory Docker, bought domain and separate CLI UI with the root plan. |
| [Practice HTML](original/Kinezi.html) | Accepted interaction reference | Preserve feel, selection, hand arrangement, legible cards and scoring. Rebuild with a shared validated engine and per-player state. |

**Confirmed under the current handoff.** Three fixed seats, 15–20 members, up to six full tables, nine deals. No outstanding combination, scoring or turn-order questions. English-first copy, basic statistics, optional table audio, private chat and no production AI are in the working release scope. Keep advanced statistics, grouped dragging, spacing and undo behind the first playable match.

## Prototype review

**Verified locally.** Headless Chrome 158.0.8127.108 with Playwright Core 1.66.1 ran the original file offline in isolated browser contexts. The checks used mouse and emulated touch. No personal profile, real phone or Safari session was involved.

| Viewport | Observed result |
| --- | --- |
| 1366 × 768 | One 16-card row. Mouse reorder from index 0 to 12, opening play, both bot responses and score dialog worked. |
| 390 × 844 and 360 × 740 | Two portrait rows, eight cards each. Emulated touch moved 4♥ to index 12 across rows. Primary controls visible. |
| 844 × 390 | Single row fits horizontally. Page height reached 668 px and Play ended at y=601. Shorten the table and move secondary controls for short landscape screens. |

Across all four sizes the test selected non-adjacent cards, deselected, cleared, checked disabled lead Pass and invalid first Play, played 4♥ and checked surviving order. Observed no horizontal overflow. A full nine-deal playthrough and physical device testing remain future work.

**Keep.** Green inset table, upper opponents, current-play label, turn hint, raised selected cards, clear insertion cue, small scoreboard, live legality feedback and a deliberate Play button. The CSS overlaps cards and wraps at phone width. The JS distinguishes a drag after a seven-pixel movement. Treat that threshold as a starting point for device tests.

**Replace.** Demo dealing uses `Math.random` and swaps 4♥ into the first human slot. Both bots search hand subsets on the main thread. The page holds every hand, mutates globals, redraws via `innerHTML` and uses inline handlers. Buttons gate normal interaction, but `move` lacks ownership and actor checks. Direct probes showed `combo([0,0])` returns a pair and `combo([48])` a single. Reject both at real boundaries. Ordinary same-suit runs scored as Flush and Poker plus kicker was rejected. No other confirmed ordinary-play rule mismatch emerged in this limited review.

The demo does not persist hand order, authenticate, recover after restart, provide controlled multi-device play, expose keyboard card controls, sort, group scores by round or support real communication. Its manual Next action and first dealer marker are examples. Preserve the observed flow without copying its implementation.

## Architecture decisions

| ID and status | Decision and rationale |
| --- | --- |
| D1 · Accepted | Strict TypeScript and pnpm. Use compact integer IDs instead of historical display strings. Share one pure engine for rules and previews. The bottom player's next seat is upper right. |
| D2 · Accepted | Check engine correctness first, then reuse a single responsive table in local and socket modes. Validate a three-client match before building profile, history and audio features. Development identity and memory-only persistence never ship. |
| D3 · Accepted | One Node service and PostgreSQL. A serialized queue per table plus conditional transactional writes handles retries and restart. Store a current snapshot and bounded receipts, derive statistics from finished results. |
| D4 · Accepted | Start with React reducers, CSS and dnd-kit. Defer extra state libraries pending measurement. Separate chat and WebRTC from turns. Use in-memory bounded chat to avoid idle database traffic. |
| D5 · Accepted | Pin isolated Node 24.24.0 and JS-based pnpm 11.29.1 for this Intel Mac. Biome combines lint and formatting. Keep production libraries, fast-check and browser test runners out of the root until needed. |
| D6 · Proposed | Use one free service and managed database in nearby European regions if available. Expose a provider URL only with authorization. Keep the test environment local until a remote trial is approved. |
| D7 · Proposed | Limit chat to the last 50 messages per channel in memory, 500 characters each, with no guarantees after restart. Purge closed action details after 30 days, retain completed scores. Revisit once actual volume is known. |
| D8 · Accepted | Replay only the current deal from its private starting hands and validated intentions during restoration. Derive the turn, current hands, scores and top play instead of trusting independently mutable copies. Keep versions and request receipts in the future server envelope. |
| D9 · Accepted | Keep the seedable simulation source in engine tools and Node crypto in `apps/server/src/deal.ts`. Only the latter is for production dealing. Use native TypeScript execution in the pinned Node runtime for the simulator. |
| D10 · Local implementation | Use Practice for immediate solo testing and offer Pass & play for three people sharing one device. Both use the same engine, include all three seats in the random opening deal and wait for Next deal. Keep this controller out of release builds. |

**Phase 3 trial, 2026-12-26.** One loopback process holds a match for three temporary identities. Use fresh tabs to simulate three players. A duplicate with the same session must explicitly take control. For this trial any controlling player may choose Next deal. The server accepts a single transition at the current version. Review this convention during the owner trial.

**Phase 4 storage, 2026-12-26.** Use PostgreSQL 17.12 on a private Unix socket for the prepared Mac. The trial schema is separate from the club schema. Persist snapshots and receipt versions together. Test restart before and after commit with real processes. The existing memory-only development table stays available. No external database is required. The workspace TypeScript check skips library declaration internals because Drizzle references multiple optional database drivers. Project sources remain under strict checks and the engine has an independent platform-free check.

**Phase 4 identity, 2026-12-26.** Use a local one-time owner link with a one-hour lifetime. Club invitations are single use and valid for 24 hours. A session lasts 30 days. Recovery replaces the saved code and signs the member out elsewhere. These are initial implementation defaults. Review them before an external trial. The club uses authenticated multiplayer tables. The development trial stays isolated.

## Owner decisions

| ID | Status | Recommendation and point of impact |
| --- | --- | --- |
| Q1 | Confirmed by owner | Randomly choose the first dealer at the start of every match. The marker rotates counter-clockwise and never determines the opening turn. |
| Q2 | Confirmed by owner | Advance manually with Next deal after everyone has had time to see the score. No countdown. The shared device uses one button. |
| Q3 | Confirmed by owner | When one player is offline, both remaining players must agree to abandon the unfinished match without a winner. Clear pending votes on changes in the connected player set. |

None of these changes classification, turn rules or scoring. In the engine, keep the first dealer explicit, advancement a separate operation and abandonment authorization outside the reducer.

## Operating assumptions and limits

**Verified published terms, subject to change.** Check terms, region, account-level consumption and spend controls again before any service is enabled. No account, usage or billing configuration was inspected.

| Provider | Relevant included allowance | Consequence |
| --- | --- | --- |
| [Render Free](https://render.com/docs/free) on [Hobby](https://render.com/pricing) | 750 service hours per workspace per month. Hobby includes [5 GB outbound and 500 standard build minutes](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses). | After 15 idle minutes, wake can take about a minute. Disk is ephemeral. Render discourages Free for production. Without a payment method excess bandwidth can suspend service and exhausted builds can block deploys. Avoid paid spillover. |
| [Neon Free](https://neon.com/pricing) | Per project, 100 CU-hours monthly, 1 GB storage and 5 GB egress. Compute scales to zero after five idle minutes. | Compute or transfer exhaustion can suspend access until reset. Monitor storage and keep an independent backup. |
| [GitHub Free Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Monthly included compute value of USD 12 and 500 MB artifact allowance for the Free plan. | Shared account usage matters. Use short Linux jobs, cancel superseded runs, run heavy simulation separately and disable paid overage. |
| [Cloudflare Realtime](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) | First 1,000 GB/month combined SFU and TURN egress, then USD 0.05/GB. | No assumption of a hard free cap. Keep TURN credentials disabled unless zero-spend operation is verified or the owner separately authorizes exposure. Direct calls may fail on restrictive networks. |

**Estimate, not a guarantee.** Target USD 0/month, no domain or paid infrastructure. For illustration, 80 active database hours at 0.5 CU use 40 CU-hours. At 100 table-hours per month and one action per five seconds, three 2 KB views per action use about 432 MB before transport overhead, assets, chat and database traffic. At 100 fully relayed three-person table-hours, six outgoing streams of 64 kbit/s use roughly 17.3 GB before overhead. These are assumptions for budgeting, not measurements. Six concurrent tables do not imply six web services. Check measured use under load. If limits cannot be enforced, stop that integration and discuss options before incurring charges.

## Implementation references

- [Node 24 build targets](https://github.com/nodejs/node/blob/v24.x/BUILDING.md), [pnpm compatibility](https://pnpm.io/installation), [Vitest prerequisites](https://vitest.dev/guide/) and [Playwright system requirements](https://playwright.dev/docs/intro#system-requirements).
- [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [WebSocket security](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html) inform the planned identity and origin controls.
- [Node randomInt](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptorandomintmin-max-callback) and [Cloudflare short-lived TURN credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/) inform the server adapters.

### Hosted trial feedback

The owner approved [Cloudflare public STUN](https://developers.cloudflare.com/realtime/turn/faq/) for direct voice connections. Cloudflare describes STUN as free and unlimited. The endpoint can see public network addresses. TURN is outside this approval. Restrictive NAT or firewall rules can still block calls.

After scoring, each client displays the last public combination and finisher for three seconds before opening scores. The delay is local and leaves server commits unchanged. Show one card back per remaining opponent card from public counts. Keep the active seat visible using a larger portrait, a gold pointer and a highlighted name area sized for the viewport.
