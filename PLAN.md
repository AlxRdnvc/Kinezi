# KINEZI development plan

**2026-12-25 · Phase 0 completed · 4 of 40 tasks completed.** Current task is owner review of the foundation. Phase 1 has not started. No local blocker for the engine. Remote CI has not run. Official Playwright host support excludes Ventura, so run the browser suite on supported Linux and keep real devices in the release gate.

**Next after review** — P1.1. Verify `pnpm check`, then start with failing tests for the 48 unique IDs, valid boundaries, duplicate rejection and ordering. See [rules](docs/RULES.md) and [open decisions](docs/DECISIONS.md). Changes to the historical plan are captured here only.

The shortest route to three people playing is through a verified engine, one reusable table and a restricted development server. Prove the network game in Phase 3. Introduce durable storage and real identity before any external trial. Keep voice and PWA work independent from basic play.

## Working agreement

Each checkbox is one deliverable with a verifiable exit condition. Update the box and status after each meaningful task. Run focused tests during development and the full regression suite at phase boundaries. Record actual evidence, blockers and next action here. Stop for owner review between major phases. No automatic commits, pushes or deployment.

## Phase 0 · Foundation · COMPLETED

- [x] P0.1 Inspect the workspace, tools and all five original files. Exercise the prototype at phone and desktop sizes and reconcile discrepancies in [DECISIONS.md](docs/DECISIONS.md).
- [x] P0.2 Establish [scope](PROJECT_SPEC.md), rules, independent counts, [state machine and storage](docs/ARCHITECTURE.md), [protocol](docs/PROTOCOL.md) and [working instructions](AGENTS.md).
- [x] P0.3 Initialize local Git and the private pnpm workspace. Pin the isolated runtime, strict TypeScript, lint, formatting and Vitest. Generate the lockfile and configure a Linux CI workflow.
- [x] P0.4 Verify frozen installation, local checks and original byte integrity. Provide [reproduction instructions](README.md), costs, risks and this review checkpoint.

**Verified locally.** Offline frozen installation succeeded. Biome lint and format checks, strict TypeScript and five Vitest archive integrity tests passed. Independent arithmetic matched all expected counts. Headless local Chrome exercised four viewports. No gameplay code or game-engine tests exist yet.

## Phase 1 · Engine · PLANNED

- [ ] P1.1 Build validated integer card IDs, rank/suit ordering and deck. Verify all 48 IDs and 48² comparisons. Reject invalid and duplicate IDs. Add a platform-free package typecheck.
- [ ] P1.2 Inject uniform randomness, isolate the server crypto adapter and use seeded fixtures in tests. Prove reproducibility and 16/16/16 card conservation across at least 1,000 seeds.
- [ ] P1.3 Classify all seven shapes and compare strictly. Cover invalid shapes, every single/pair comparison, suit ties, five-card hierarchy and Poker isolation. Run a separate exhaustive test over 1,712,304 five-card subsets and verify all counts.
- [ ] P1.4 Implement immutable turns, first lead and responses. Exercise each 4♥ opening, both pass examples, re-entry, wrong turns, foreign cards and unchanged state on rejection.
- [ ] P1.5 Finish deals and matches, rotate the dealer, validate serialization and private views. Test immediate closure, previous-winner opening, nine scores, both draw sizes, terminal rejection and hidden hands.
- [ ] P1.6 Build a legal-move generator grouped by rank, suit and current category. Cross-check against an independent brute-force implementation with fast-check. Include shrinking and reproducible failing seeds.
- [ ] P1.7 Run a small seeded CI sample and separate `pnpm sim --matches 10000 --seed 12345`. Check every transition for termination, turn legality, conservation, duplicates and score consistency. Report runtimes, seeds, match counts and coverage. Target at least 95% of engine lines and branches.

## Phase 2 · Playable local table · PLANNED

- [ ] P2.1 Build one responsive React table with three correctly oriented seats, hand, pile, grouped score display, centralized English strings and a development-only hot-seat controller with concealed handoffs.
- [ ] P2.2 Implement tap, non-adjacent selection, Clear, legal feedback, Play and Pass. Match the practice flow and approved inter-deal behavior using the shared engine.
- [ ] P2.3 Implement free mouse/touch reorder, cross-row insertion, rank/suit sorting and local order recovery. Verify survivor order and off-turn rearrangement without game actions.
- [ ] P2.4 Play a local match and run Playwright at 360×740, 390×844, 844×390, 768×1024 and desktop sizes. Keep controls usable in landscape and prevent horizontal overflow and drag-induced scroll.

## Phase 3 · First three-client match · PLANNED

- [ ] P3.1 Build shared validated contracts and Fastify/Socket.IO with three distinct development identities, one private table and a release guard against development credentials.
- [ ] P3.2 Implement per-table serialized actions, anti-replay receipts, version checks, individual views and sync in a memory-only development repository. Reject malformed, stale, unauthorized and simultaneous invalid moves.
- [ ] P3.3 Connect the same table UI. Test pending buttons, reconnect, dropped acknowledgements, read-only tabs, explicit takeover and continued play before a disconnected player's turn.
- [ ] P3.4 Finish nine deals in three isolated browser contexts. Assert consistent public state, private payloads and identical final scores. Run an owner three-player trial locally.

## Phase 4 · Private club and durable recovery · PLANNED

- [ ] P4.1 Add local PostgreSQL, Drizzle migrations, environment validation and constraints. Verify migration from empty storage and concurrent seat/start protection.
- [ ] P4.2 Implement revocable invitations, unique profiles, secure cookies and one-use rotating recovery. Test replay, expiry, origin, authorization, rate limits and device recovery.
- [ ] P4.3 Deliver lobby, online friends, table creation, links, readiness, resumption and agreed abandonment policy. Verify access isolation and frozen seats.
- [ ] P4.4 Commit snapshots, receipts and scores transactionally. Inject failed writes and crashes before and after commit. Verify exactly one outcome after retry and restart.
- [ ] P4.5 Rehearse refresh, tab closure, network switching and competing devices with persistent identity. Resume the correct hand and version without revealing private order or applying a move twice.

## Phase 5 · Mobile experience and PWA · PLANNED

- [ ] P5.1 Refine gestures, focus, keyboard alternatives, safe areas, contrast and motion. Profile dragging and renders on real phones. Consider spacing, group drag and undo after basic gestures pass.
- [ ] P5.2 Ship manifest, icons, optional standalone display and static-only caching. Test upgrades across an active match, reconnection and offline feedback with no sensitive cache entries.
- [ ] P5.3 Verify real iPhone Safari and Android Chrome, desktop Chrome, Safari and Edge, plus Firefox where practical. Compare with the reference and record fixes and remaining limits.

## Phase 6 · Results and rematch · PLANNED

- [ ] P6.1 Complete the saved scoreboard and match detail with nine rows, round subtotals, running totals and correct draw presentation. Verify against stored results.
- [ ] P6.2 Deliver the profile, recent matches, leaderboard and basic statistics. Test empty histories, draws and exclusion of unfinished and abandoned matches.
- [ ] P6.3 Rematch by consent at the same table with a new match ID. Preserve prior results and reject delayed actions from the old match.

## Phase 7 · Communication · PLANNED

- [ ] P7.1 Add separate bounded lobby and table chats, unread indicators, emoji and responsive panels. Test access, rate limits, text safety and uninterrupted dragging.
- [ ] P7.2 Add authenticated WebRTC signaling, two-peer mesh, negotiation, ICE restart and short-lived relay credentials conditional on zero-spend verification. Test outsider rejection.
- [ ] P7.3 Build optional join, leave, mute, deafen and speaker status. Verify permission denial, track disposal, rematch continuity and playable cards on call failure.
- [ ] P7.4 Run three-person audio trials on physical devices and different networks, including forced relay if approved. Document background limitations and connection failures.

## Phase 8 · Release validation · PLANNED

- [ ] P8.1 Produce a single-origin production build. Verify no dev identities, private snapshots, secrets or debug tools ship. Recheck quotas, budgets and region choices.
- [ ] P8.2 Write `docs/DEPLOYMENT.md` with migration, backup, restore and rollback procedures. Prove recovery on isolated data and after service suspension.
- [ ] P8.3 Run 18 clients at six independent tables, including long sessions and varied Serbia/US latency and packet loss. Report responsiveness, memory, duplicates, isolation, usage and restart behavior.
- [ ] P8.4 With explicit authorization only, configure private repository, CI and free provider trial. Verify TLS, database access, cold starts, redacted diagnostics and zero-cost safeguards.
- [ ] P8.5 Run full regression, privacy checks and several real nine-deal matches including US players, phones, refresh and network loss. Resolve critical defects before acceptance.
- [ ] P8.6 Obtain explicit release approval. Deploy only within that approval, verify invitation flow and recovery, and document user guidance and observed usage.

## Owner involvement estimate

Hands-on review and testing only, excluding engineering time, waiting and other players' time. Estimates assume one review cycle per phase. Total remaining owner effort is roughly **9.5–18 hours**.

| Phase | Owner time | Activity |
| --- | --- | --- |
| 0 | 15–30 min | Review decisions and foundation |
| 1 | 30–60 min | Check rule examples and simulation findings |
| 2 | 45–90 min | Compare touch and local play with practice |
| 3 | 1–2 h | Three-player trial |
| 4 | 1–2 h | Invitations, recovery, abandonment and device switches |
| 5 | 1–2 h | Phones, install and updates |
| 6 | 30–60 min | Verify scores, history and rematch |
| 7 | 1.5–3 h | Audio and network trials |
| 8 | 3–5 h | Provider approval, real matches, restore and acceptance |
