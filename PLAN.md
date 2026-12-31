# KINEZI development plan

**2026-12-31 · Phase 8 hosted trial · 32 of 40 tasks completed.** The hosted trial uses Render Free and Neon Free in Frankfurt.

**2026-12-31 table and communication update** — Refined the leather rail, countdown and profile. Added profile shortcuts (migration 0005), a device-local unread cursor, club-wide paginated results and average position and stars. Show final cards for three seconds, then close final scores after three seconds. Shortened connection detection and resync stale sessions while retaining action IDs and controller checks. Fixed stacked observer decoration collapsing chat at 320×568. Allowed time for slow reloads within the rematch fixture, kept simulated chat time monotonic and timed the last move in the browser.

Passed pnpm check (60 tests), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests in 58.4 s, 84.3 s together with the Chrome fixture). The fixture checked control bounds at 15 sizes and measured 3.05 s of final play then 3.00 s of results. Focused pnpm exec playwright test cases passed for full house visibility (11 s), two lost acknowledgements (8.3 s) and a complete nine-deal shared match with restart (2.5 min). Next verify hosted bundles and physical phones. No exact pixel comparison or reproduction of the original live stall on its device.

**2026-12-30 fixed club backdrop** — Kept the textile mounted across navigation, matched chat decoration, refined rail, cards, profile, grouped directory and ranking panels. Added a browser assertion for persistent background identity. Passed pnpm check (58 tests), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 185.2 s, 200.9 s total). Local Chrome fixtures checked horizontal fit and background bounds at 15 sizes across lobby, directory, profile, standings and practice. Retried a screenshot timeout with a longer capture window. Short screens scroll profile content. Verify physical mobile rendering and safe areas. No pixel equality claim.

**2026-12-30 Gentlemen’s Club Edition** — Reworked the club shell, lobby seating and navigation. Show only the seated player's table, otherwise the directory and a single spare table. Host departure still closes the waiting table, explicitly labelled when others are seated. Reused existing controls and kept server, engine, gameplay and API unchanged. Passed pnpm check (58 tests), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 152.1 s, 172.0 s total). Chrome fixture checks covered both layouts at the 13 requested sizes plus 568×320 and 844×390, where only the table list needs vertical scrolling. Reviewed six palette/layout screenshots and checked independent overflow with 17 simulated members. Next verify hosted assets, physical iOS and Android safe areas and installed PWA scrolling.

**2026-12-30 visual redesign** — Applied Emerald Club, Royal Burgundy and Black Diamond across the club and game. Added local OFL fonts, a WebP texture atlas, decorative canvas trim and SVG ornament. Preserved gameplay and server contracts. Compared Chrome fixture measurements against the previous client across 15 viewport sizes. Felt and card sizes stayed unchanged, and short landscape chat gained width. Fixed the whole-table click target and wrapped emoji line height. Extended viewport coverage and separated layout checks from timed chat expiry in the browser test. Passed pnpm check (58 tests), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 166.9 s, 181.8 s for the full sequence). The single offline client JS bundle is now 359 kB gzip with local artwork and fonts. Check hosted assets and test physical phone performance and installed PWA rendering. Chrome standalone simulation is not a device test.

**2026-12-30 navigation, countdown and themes** — Added club page history, persistent navigation, compact profile and standings, 4H/2C branding, local emerald, burgundy and anthracite palettes, inactive seat portraits and a five-second cancellable start. Cole can retire a profile outside active seats and rematch windows. Name-only access still permits impersonation. Passed pnpm check (58 tests, 23.1 s), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 58.1 s). Tested non-admin denial, re-registration, cancellation, profile-to-game navigation, back and seat recovery. Local Chrome layout checks covered five viewport sizes. Verify deployed assets, installed icon refresh and physical mobile back gestures.

**2026-12-30 membership and placements** — Migration 0004 stores group membership on profiles, including the existing Cyrillic Radan profile. Cole can edit other members. Show registered players with presence, avatars and two rows of statistics ranked by first-place rate. Passed pnpm check (58 tests, 18.7 s), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 48.9 s, 56.5 s including build). Verified addition, revocation, non-admin denial, offline listing and placement totals. Verify deployed assets and classification of the two December 29 matches. Name-only login still allows impersonation.

**2026-12-29 standings and chat** — Split completed matches by current family membership for personal stats and ranking. Name-only access cannot authenticate a real person. Moved lobby chat to the bottom bar, added viewport-aware full history, fixed the quick composer, wrapped felt messages in ten-second bursts, locked scores for five seconds and simplified sorting to rank. Passed pnpm check (58 tests, 14 s), pnpm test:e2e (21 tests, 6.9 min), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 43.1 s, 50.1 s including build). Covered simulated viewport shrink, small-screen overlap, chat expiry and restart, mixed membership and access denial. Verify production assets and physical iOS and Android keyboard behavior in browsers and installed apps.

**2026-12-28 club interface** — Restyled the club, profiles, dialogs, player and observer screens with local vector artwork. Grouped the nine deals, consolidated the status area and sound controls and kept live chat history in the open table. Passed pnpm check (58 tests, 11.4 s), pnpm build (6.1 s), pnpm test:e2e (21 tests, 234.9 s), a focused Playwright table rerun (16 tests, 52.5 s) and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts (3 tests, 53.6 s). Local Chrome checks with simulated table data covered 97 viewport sizes, 16 safe-area settings and a 58-message conversation. Verify the deployed PWA and physical iOS and Android layouts, keyboard behavior and audio controls.

**2026-12-28 observers and automatic passes** — Added public table views, deal and score discovery, spectator chat and three-second entry notices. Skip responders with insufficient public card counts and replay forced passes atomically. Passed pnpm check (56 tests, 18.8 s), pnpm build, KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 48.6 s) and pnpm sim --matches 10000 --seed 12345 (90,000 deals, 51.2 s). Verified observer frames and live play in Chrome and simulated layouts at four sizes. Verify hosted bundle and physical mobile devices.

**2026-12-28 lobby seats** — Serialized seat claims across devices. Release disconnected waiting seats, transfer hosting, hide unavailable players and keep one virtual empty table. Start on the third ready checkbox and enter play on all three clients. Allow 30 seconds for a whole-game outage. Passed pnpm check (55 tests, 23.6 s), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts apps/server/tests/database.integration.ts (4 tests, 38.1 s). Includes competing joins, departure, host transfer, automatic start and recovery. Verify hosted assets, whole-game outage timeout and physical devices.

**2026-12-28 table messages** — Show up to three messages on the felt at 70% opacity for 30 seconds after the last message. Open the same history from the felt or header while keeping the composer below the hand. Enlarged the table, reduced action sizes, highlighted the turn and retained selection feedback without a permanent hint. The reminder remains active while reading table history. Passed pnpm check (55 tests, 15.7 s), pnpm test:e2e (21 tests, 238.9 s), pnpm build and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts (3 tests, 63.4 s). Chrome with simulated table states covered 24 viewport sizes and confirmed expiry, renewal and stable card placement. Verify the hosted assets and physical iOS and Android keyboard and PWA behavior.

**2026-12-27 responsive game and chat** — Added an inline 5.5-second preview, nonmodal table history, inactivity dismissal and keyboard-aware composer. Preserved existing chat transport, controls and rules. Adjusted felt and hand sizing with viewport height and width. pnpm check passed (55 tests, 19.5 s), pnpm test:e2e passed (21 tests, 211.6 s), pnpm build passed and KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts tests/release.integration.ts passed (3 tests, 45.1 s). Chrome verified ten club viewports, live delivery during drag, draft retention and first-tap selection. Verify hosted assets and check physical keyboards, safe areas and other browser engines.

**2026-12-27 table audio and navigation** — Original synthesized card slide and paired fingertip knocks. Added a persistent effects switch independent of voice and a bordered lobby button. pnpm check passed (55 tests, 18.1 s), targeted pnpm test:e2e passed (12 tests, 37.4 s). Fixed the mobile voice toolbar override detected by the new layout assertions. pnpm build and local club integration passed (2 tests, 43.7 s combined). Check the hosted client, then evaluate timbre on physical speakers.

**2026-12-27 lobby and profile update** — Finished offers expire after one minute, including on PWA resume. Closed records retain history. Explicit departure cancels the offer or ends a live game after confirmation. Added 216 locally drawn portrait options and lobby thumbnails. pnpm check passed (55 tests, 16.9 s), pnpm build passed, KINEZI_LOCAL_DB=1 node --test tests/club.integration.ts apps/server/tests/database.integration.ts tests/release.integration.ts passed (4 tests, 34.1 s). Chrome covered expiry with a backdated finish, departure with peers offline, preserved history and profile images. Verify hosted bundle and physical PWA resume.

**2026-12-27 scores and communication** — Added cumulative rows with win stars, cropped photos, move and reminder cues, voice playback recovery and quick replies. pnpm check passed (55 tests, 31.4 s). pnpm build plus local database, club and release integration passed (4 tests, 56.1 s) after allowing consecutive sends before acknowledgement. pnpm test:e2e passed 20 of 21 in 225.7 s including nine deals. Updated the obsolete three-body practice assertion and reran that case successfully (16.3 s). Chrome used simulated microphones and direct and relayed audio. Verify the hosted migration and client, then check real speakers and microphones on mobile browsers and installed apps.

**2026-12-27 automatic leads and quick chat** — Publicly unbeatable plays of one to four cards return control after three seconds. Replay includes both forced passes in one version. Table chat now has a persistent composer and the clear action separates pass from play. pnpm check passed (55 tests, 14.7 s), pnpm sim --matches 10000 --seed 12345 passed (90,000 deals, 43.2 s), KINEZI_LOCAL_DB=1 pnpm test:db passed (10.7 s), pnpm build passed (7.5 s), club and release integration passed (3 tests, 31.8 s). pnpm test:e2e passed (20 tests, 3m20s) after separating scripted low-card sweeps from the forced-lead test. Screen checks used Chrome viewports. Physical testing remains open.

**2026-12-27 five-card correction** — Only mixed runs, full houses and straight flushes are legal. This supersedes the original shape counts. Regression tests reject the reported clubs and a broken suited opening. Passed pnpm check (52 tests, 16.3 s), pnpm exhaustive (8.6 s, 10,516 legal shapes across all sizes including 28 straight flushes), pnpm sim --matches 10000 --seed 12345 (90,000 deals, 35.9 s simulation), pnpm build (9.9 s) and targeted Playwright practice and full-house tests (2, 27.6 s).

**2026-12-27 practice and table readability** — The lobby starts an ephemeral two-bot match with the signed-in name. Shared table components emphasize the current turn, show exact remaining backs and a two-row running score. The name cookie renews for 365 days. Navigation bypasses cached HTML, resume compares builds and defers reload during play. Passed pnpm check (50, 14 s), pnpm test:e2e (19, 3m38s), pnpm build (8 s), club and release integration with KINEZI_LOCAL_DB=1 node --test (3, 33 s). Includes simulated update, practice isolation and score initials. Physical phones remain unverified.

**2026-12-27 profile installation** — Capture the one-use browser prompt before opening the profile. Provide mobile and desktop instructions when unavailable and show installed status in standalone mode. pnpm check passed (50 tests, 13.3 s). pnpm test:club passed (2 tests, 31.3 s) including synthetic prompt, installation event and device-specific hints at 375 px. Physical home-screen installation remains part of P5.3.

**2026-12-27 hosted revision** — Owner requested a clean start, name-only login, one spare table and Serbian UI. Anyone can assume any name. Added seat handoff, updated shell activation and capped voice fallback without recording. Reset only hosted game rows once before rollout, never on application startup.

Local checks passed. pnpm check (50 tests, 10.6 s), pnpm test:e2e (19, 3.2 min), club and release integration via KINEZI_LOCAL_DB=1 node --test (3, 35.2 s), pnpm test:restart (29.2 s), pnpm test:load (six tables, 76 s, zero violations). Browser audio used simulated microphones.

**Next action** — Retest voice and chat with three physical devices on separate networks and verify a cold wake. Continue sustained load, network loss, physical device and three-player trials.

The shortest route to three people playing is through a verified engine, one reusable table and a restricted development server. Prove the network game in Phase 3. Introduce durable storage and real identity before any external trial. Keep voice and PWA work independent from basic play.

## Working agreement

Each checkbox is one deliverable with a verifiable exit condition. Update the box and status after each meaningful task. Run focused tests during development and the full regression suite at phase boundaries. Record actual evidence, blockers and next action here. Stop for owner review between major phases. No automatic commits, pushes or deployment.

## Phase 0 · Foundation · COMPLETED

- [x] P0.1 Inspect the workspace, tools and all five original files. Exercise the prototype at phone and desktop sizes and reconcile discrepancies in [DECISIONS.md](docs/DECISIONS.md).
- [x] P0.2 Establish [scope](PROJECT_SPEC.md), rules, independent counts, [state machine and storage](docs/ARCHITECTURE.md), [protocol](docs/PROTOCOL.md) and [working instructions](AGENTS.md).
- [x] P0.3 Initialize local Git and the private pnpm workspace. Pin the isolated runtime, strict TypeScript, lint, formatting and Vitest. Generate the lockfile and configure a Linux CI workflow.
- [x] P0.4 Verify frozen installation, local checks and original byte integrity. Provide [reproduction instructions](README.md), costs, risks and this review checkpoint.

**Verified locally.** Offline frozen installation succeeded. Biome lint and format checks, strict TypeScript and five Vitest archive integrity tests passed. Independent arithmetic matched all expected counts. Headless local Chrome exercised four viewports. These were the pre-engine baseline checks.

## Phase 1 · Engine · COMPLETED

- [x] P1.1 Build validated integer card IDs, rank/suit ordering and deck. Verify all 48 IDs and 48² comparisons. Reject invalid and duplicate IDs. Add a platform-free package typecheck.
- [x] P1.2 Inject uniform randomness, isolate the server crypto adapter and use seeded fixtures in tests. Prove reproducibility and 16/16/16 card conservation across at least 1,000 seeds.
- [x] P1.3 Classify all seven shapes and compare strictly. Cover invalid shapes, every single/pair comparison, suit ties, five-card hierarchy and Poker isolation. Run a separate exhaustive test over 1,712,304 five-card subsets and verify all counts.
- [x] P1.4 Implement immutable turns, first lead and responses. Exercise each 4♥ opening, both pass examples, re-entry, wrong turns, foreign cards and unchanged state on rejection.
- [x] P1.5 Finish deals and matches, rotate the dealer, validate serialization and private views. Test immediate closure, previous-winner opening, nine scores, both draw sizes, terminal rejection and hidden hands.
- [x] P1.6 Build a legal-move generator grouped by rank, suit and current category. Cross-check against an independent brute-force implementation with fast-check. Include shrinking and reproducible failing seeds.
- [x] P1.7 Run a small seeded CI sample and separate `pnpm sim --matches 10000 --seed 12345`. Check every transition for termination, turn legality, conservation, duplicates and score consistency. Report runtimes, seeds, match counts and coverage. Target at least 95% of engine lines and branches.

### Phase 1 verification on Intel macOS, Node 24.24.0

| Check | Local result |
| --- | --- |
| Frozen offline install and `pnpm check` | Three workspace projects, lint, formatting, two TypeScript checks and 33 tests passed. Check command took 11.19 s |
| `pnpm coverage` | 185/185 executable lines and 221/221 branches in engine source according to Vitest V8. Command took 3.52 s |
| `pnpm exhaustive` | One separate test passed. Every size 1–5 subset agreed with independent classification and comparison keys. 1,712,304 five-card subsets, 13,656 valid combinations across all sizes. Command took 4.28 s |
| Differential and property tests | 250 random hands at seed 15347 plus structured hands. 30 seeded transition traces of 60 actions at seed 84231. Also checked 1,000 distinct shuffle seeds |
| `pnpm sim --matches 100 --seed 12345` | 900 deals and 47,838 actions in 0.40 s of simulation |
| `pnpm sim --matches 10000 --seed 12345` | 90,000 deals and 4,783,524 actions including passes. 516 drawn matches. Longest deal 93 actions. 38.20 s of simulation, 39.16 s including command startup |

No invariant failures were observed. The trials use uniformly sampled legal actions. They measure engine behavior, not human strategy, device rendering, network or database performance. The new CI jobs are configured locally and await an authorized push.

## Phase 2 · Playable local table · COMPLETED

- [x] P2.1 Build one responsive React table with three correctly oriented seats, hand, pile, grouped score display, centralized English strings and a development-only hot-seat controller with concealed handoffs.
- [x] P2.2 Implement tap, non-adjacent selection, Clear, legal feedback, Play and Pass. Match the practice flow and approved inter-deal behavior using the shared engine.
- [x] P2.3 Implement free mouse/touch reorder, cross-row insertion, rank/suit sorting and local order recovery. Verify survivor order and off-turn rearrangement without game actions.
- [x] P2.4 Play a local match and run Playwright at 360×740, 390×844, 844×390, 768×1024 and desktop sizes. Keep controls usable in landscape and prevent horizontal overflow and drag-induced scroll.

### Phase 2 verification on Intel macOS, Node 24.24.0 and local Chrome

| Check | Local result |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` and `pnpm check` | Four workspace projects. Install took 0.64 s. Lint, formatting, four TypeScript checks and all 41 tests passed in 15.31 s. The eight new tests cover local control, practice through nine deals, handoffs, ordering and blocked storage. |
| `pnpm build:local` | Passed in 4.47 s. Gzip sizes of 83.68 kB JS and 7.21 kB CSS. Default `vite build` rejected the local controller as intended. |
| `pnpm test:e2e` | All 14 tests passed in 1.1 min. The shared match took 26.6 s. A player led singles while the others passed. Checked all nine totals, dealer rotation, previous winner opening, concealed hands, manual progression and restart. |
| `pnpm coverage` and `pnpm exhaustive` | Engine 185/185 lines and 221/221 branches in 7.91 s. Independent subset comparison including 1,712,304 five-card hands passed in 9.63 s. |
| `pnpm sim --matches 10000 --seed 12345` | 90,000 deals and 4,783,524 actions, 516 draws and no invariant failures. Simulation took 31.25 s, 33.50 s including startup. |

Browser layout checks covered 360×740, 375×667, 390×844, 768×1024, 568×320, 667×375, 844×390, 1366×768 and 1920×1080. A five-card play also fit at 744×700. Checked mouse and emulated touch, cross-row drag without page scroll, keyboard reordering, both sorts, off-turn changes, invalid first plays, handoff with blocked storage and survivor order after two passes. Fixed a narrow header, an extra tablet row and pile overlap. The controls remain on screen at 844×390 where the original required scrolling.

The owner confirmed random first dealer and manual Next deal. Practice uses a normal deal, so a computer may open. Local play assumes a trusted device. Refresh starts a new match. Chrome on Ventura is outside official Playwright host support. The manual Linux CI workflow is configured locally. No real phone, Safari, network game, external service or deployment was tested in this phase.

## Phase 3 · First three-client match · IN PROGRESS

- [x] P3.1 Build shared validated contracts and Fastify/Socket.IO with three distinct development identities, one private table and a release guard against development credentials.
- [x] P3.2 Implement per-table serialized actions, anti-replay receipts, version checks, individual views and sync in a memory-only development repository. Reject malformed, stale, unauthorized and simultaneous invalid moves.
- [x] P3.3 Connect the same table UI. Test pending buttons, reconnect, dropped acknowledgements, read-only tabs, explicit takeover and continued play before a disconnected player's turn.
- [ ] P3.4 Finish nine deals in three isolated browser contexts. Assert consistent public state, private payloads and identical final scores. Run an owner three-player trial locally.

### Phase 3 verification on Intel macOS, Node 24.24.0 and Chrome

| Check | Local result |
| --- | --- |
| `pnpm install --offline --frozen-lockfile`, `pnpm check` and `pnpm build:local` | Frozen installation succeeded across five projects. Lint, format, strict TypeScript and 44 tests passed in 22.09 s. Local build succeeded in 11.85 s. Production startup refused the trial server. |
| `pnpm test:e2e` | All 15 passed in 1.6 min. Three-client test took 40.5 s across 422 version changes. Shared-device match took 21.9 s. |
| Server tests | Rejected invalid and unauthorized commands. Checked reconnect and controller replacement, replay after commit, changed payload under an existing action ID, stale versions and three requests to advance the same deal. Only one succeeded. |
| `pnpm coverage` and `pnpm exhaustive` | 185/185 engine lines and 221/221 branches in 9.77 s. Exhaustive classification including 1,712,304 five-card subsets passed in 10.43 s. |
| `pnpm sim --matches 10000 --seed 12345` | 90,000 deals and 4,783,524 actions, 516 draws. No invariant failures. 36.32 s of simulation and 37.87 s including startup. |

The local test server uses port 5191. Three isolated browser contexts play singles with voluntary passes for nine deals and eight manual transitions. The test checks distinct hands, rejects foreign cards, validates individual payloads, compares public fields across connections and checks the final scoreboard on all three pages. It exercises a second tab, takeover, reload, an offline seat, a lost acknowledgement and retry, a fourth join, invalid credentials and a foreign origin. A fast emulated touch release initially landed one slot early. The hand now reads the actual release coordinates. Twelve additional consecutive emulated cross-row moves succeeded in both directions.

**Owner trial pending.** Use [the three-player instructions](README.md) on one computer. Review the manual transition and hand arrangement during a real game. The loopback trial has fixed names and one in-memory match. Loss of the tab session or server restart requires a new trial. No public access, cross-device recovery or real phone testing in this phase.

## Phase 4 · Private club and durable recovery · DEVELOPMENT COMPLETE

- [x] P4.1 Add local PostgreSQL, Drizzle migrations, environment validation and constraints. Verify migration from empty storage and concurrent seat/start protection.
- [x] P4.2 Implement revocable invitations, unique profiles, secure cookies and one-use rotating recovery. Test replay, expiry, origin, authorization, rate limits and device recovery.
- [x] P4.3 Deliver lobby, online friends, table creation, links, readiness, resumption and agreed abandonment policy. Verify access isolation and frozen seats.
- [x] P4.4 Commit snapshots, receipts and scores transactionally. Inject failed writes and crashes before and after commit. Verify exactly one outcome after retry and restart.
- [x] P4.5 Rehearse refresh, tab closure, network switching and competing devices with persistent identity. Resume the correct hand and version without revealing private order or applying a move twice.

### Phase 4 lobby and recovery checks on 2026-12-26

- `pnpm test:club` passed both integration tests in 17.12 s after the build. Isolated Chrome sessions joined a private table, readied and started with 48 distinct cards. A fourth member could not enter via the match URL. A lost acknowledgement and offline/online transition produced one committed opening play. Refresh preserved local order. A second tab took control. Recovery in a fresh context restored the correct cards and version without the private arrangement.
- Q3 confirmed. Both remaining players must agree while the third is offline. Tested duplicate tabs, a non-voter disconnect and the absent player's return. Two fresh votes closed the match at version 2 without a winner or score rows.
- `pnpm check` passed with 47 tests. `pnpm build:local`, `pnpm coverage` (100% engine branches and lines), `pnpm exhaustive` (7.27 s) and `pnpm sim --matches 10000 --seed 12345` (4,783,524 moves in 35.77 s) passed.
- `KINEZI_LOCAL_DB=1 pnpm test:db` and `pnpm test:restart` passed in 3.66 s and 16.29 s of test time. `pnpm test:e2e` passed 15 tests in 1.3 min. Full nine-deal tests use the development and local tables. The club integration covers a partial match through abandonment.
- P4.5 used browser network emulation and separate browser contexts. Real network changes, physical devices and a human three-player match remain unverified.

### Phase 4 club identity checkpoint on 2026-12-26

- `pnpm install --offline --frozen-lockfile` succeeded. `pnpm check` passed in 12.50 s, including 47 tests and all four TypeScript checks. Club build now runs in the proposed CI baseline.
- `pnpm test:club` built the separate UI and passed with PostgreSQL and two isolated Chrome contexts. The test runner took 6.76 s. Verified owner setup and reload, stripped link fragment, 375 px layout, normalized name collision with rollback, rejected foreign origin, member permissions, invitation revocation and expiry, concurrent single use, recovery rotation and old-session revocation, logout, rate limit and expiry. Checked the Secure cookie flag via an injected HTTPS-origin request. No live TLS, external devices or public hosting tested.
- Repeated `KINEZI_LOCAL_DB=1 pnpm test:db` and `pnpm test:restart` with both migrations. The Node runners passed in 2.13 s and 14.60 s respectively. Database tests used disposable schemas.
- The [local owner instructions](README.md) require the private bootstrap file. The running club at port 5194 uses real profiles. The trial game at port 5192 still has its own temporary identities. Owner credentials were left unclaimed.

### Phase 4 storage checkpoint on 2026-12-26

P4.4 followed P4.1 to verify the database using the working three-client table. The [saved trial](README.md) is isolated from future club identities. No user trial was inferred from authorization to continue.

| Check | Local evidence |
| --- | --- |
| `pnpm install --offline --frozen-lockfile` and `pnpm check` | Installation succeeded. Lint, format, four TypeScript checks and 45 tests passed in 10.80 s. |
| `pnpm test:e2e` | 15 passed in 1.4 min, including the temporary multiplayer table in 24.9 s and shared-device match in 23.8 s. |
| `KINEZI_LOCAL_DB=1 pnpm db:migrate` and `KINEZI_LOCAL_DB=1 pnpm test:db` | PostgreSQL 17.12 on a private socket. Fresh and repeated migrations, competing joins and starts, failed receipt and score writes, duplicate retries, client pool reopen and nine deals passed. Exactly 422 accepted versions and 27 result rows. Test command took 4.14 s. |
| `pnpm test:restart` | Three isolated Chrome contexts and two forced application process stops on port 5193. Suppressed the first receipt after commit, then stopped the server during a blocked insert before commit. Clients recovered the same hands and seats. Two actions produced two rows after retries. Node test runner took 14.51 s excluding client build. |
| Trial availability | Saved table on loopback port 5192 responded HTTP 200. No physical phone, external server, database crash, backup restoration or permanent identity tested. |

## Phase 5 · Mobile experience and PWA · IN PROGRESS

- [ ] P5.1 Refine gestures, focus, keyboard alternatives, safe areas, contrast and motion. Profile dragging and renders on real phones. Consider spacing, group drag and undo after basic gestures pass.
- [x] P5.2 Ship manifest, icons, optional standalone display and static-only caching. Test upgrades across an active match, reconnection and offline feedback with no sensitive cache entries.
- [ ] P5.3 Verify real iPhone Safari and Android Chrome, desktop Chrome, Safari and Edge, plus Firefox where practical. Compare with the reference and record fixes and remaining limits.

### P5.1 checkpoint on 2026-12-26

One-step local undo in Sort covers drag, keyboard moves and sorting. Escape and option activation return focus to Sort. Profile and lobby margins respect device insets. Undo history stays in the mounted hand and never enters match state.

`pnpm check` passed 47 tests and `pnpm build:local` succeeded. Both `pnpm test:club` checks passed in 17.68 s. The first focused browser run missed a mouse drop during development. After edits finished, `pnpm test:e2e --grep 'non-adjacent|cross-row' --repeat-each=2` passed all four runs in 28.2 s. Monitor drag reliability. Touch was emulated. Real phones, performance and inset rendering remain unverified.

### Small-screen regression on 2026-12-26

At 320 × 568 the action row originally extended 29 px below the viewport. Compact table decoration now leaves the full hand and buttons visible. Short landscape screens open Sort upward. Leaving the menu with Tab closes it. Reduced motion suppresses card transitions. Reviewed both orientations in desktop Chrome.

`pnpm check` passed 47 tests and `pnpm build:local` succeeded. `pnpm test:e2e` passed 18 tests in 1.8 min including 11 viewport sizes, rotation with a selected card, undo, touch and both nine-deal trials. `pnpm test:club` passed both cases in 27.58 s. Physical phones remain untested.

### P5.2 checkpoint on 2026-12-26

The club build includes a standalone manifest and a versioned public shell. Local desktop Chrome reported no manifest errors or installation blockers in an isolated regular profile. All three PNGs decoded at 180, 192 and 512 pixels. No installation was performed.

`pnpm check` passed 47 tests. `pnpm test:club` passed both cases in 20.37 s excluding build. Offline reload showed a connection notice and restored the signed-in view on reconnection. A second worker waited during a live match while the original controller stayed active. Both caches contained only public paths without queries. Physical installation and device acceptance remain in P5.3.

## Phase 6 · Results and rematch · DEVELOPMENT COMPLETE

- [x] P6.1 Complete the saved scoreboard and match detail with nine rows, round subtotals, running totals and correct draw presentation. Verify against stored results.
- [x] P6.2 Deliver the profile, recent matches, leaderboard and basic statistics. Test empty histories, draws and exclusion of unfinished and abandoned matches.
- [x] P6.3 Rematch by consent at the same table with a new match ID. Preserve prior results and reject delayed actions from the old match.

### P6.1 checkpoint on 2026-12-26

Recent matches shows the signed-in member’s latest 20 completed games. The shared scorecard shows nine deals, round subtotals and cumulative totals after three and six deals, followed by final totals. Only display names and result data leave the server.

- `pnpm check` passed 47 tests. `KINEZI_LOCAL_DB=1 pnpm test:db` passed in 2.27 s. Compared all 27 saved penalties, player order, totals and lowest seats with the final engine view for each participant. Confirmed empty results for an outsider and an ongoing game.
- `pnpm test:club` passed both cases in 19.38 s. Verified empty history, exclusion after abandonment and a simulated two-way draw with known subtotals in the mobile dialog.
- Both nine-deal browser regressions passed in 54.0 s. The local club returned 401 for unauthenticated history access.

### P6.2 checkpoint on 2026-12-26

Profile and leaderboard use all complete nine-deal results. Rank by ascending mean penalties per match before rounding. Equal means share a competition rank. This is a display default subject to owner review.

- `pnpm check` passed 47 tests. `KINEZI_LOCAL_DB=1 pnpm test:db` passed in 1.76 s. Verified a full match against engine totals and synthetic ledger cases for shared lowest and higher scores, uneven match counts and exclusion of unfinished and abandoned games.
- `pnpm test:club` passed both cases in 15.87 s. Tested a real empty leaderboard and mobile rendering of the leaderboard and personal record with fixture data.

### P6.3 checkpoint on 2026-12-26

A completed club match offers a rematch in the lobby and final score dialog for 60 seconds from completion. Consent survives disconnects and can be withdrawn before the last acceptance. The leaderboard and profile now include win percentage and deals won.

- `KINEZI_LOCAL_DB=1 pnpm test:db` passed in 4.79 s. Tested withdrawal, stale consent, non-member denial, competing final confirmations, same seats, a fresh ID and version, rejection of a delayed old move and unchanged prior scores.
- `pnpm test:club` passed both cases in 32.02 s. The test played 422 transitions through the database layer, gathered consent in three browser profiles and opened the new hands. Abandoning the second game left only the first in history, with all 27 scores intact.
- Phase checks passed. `pnpm check` ran 47 tests, `pnpm build:local` succeeded and engine line and branch coverage remained 100%. Exhaustive checks took 10.07 s and the seeded 10,000-match simulation took 39.14 s. The restart test passed in 14.74 s and all 18 browser scenarios passed in 1.8 min.

## Phase 7 · Communication · IN PROGRESS

- [x] P7.1 Add separate bounded lobby and table chats, unread indicators, emoji and responsive panels. Test access, rate limits, text safety and uninterrupted dragging.
- [x] P7.2 Add authenticated WebRTC signaling, two-peer mesh, negotiation, ICE restart and short-lived relay credentials conditional on zero-spend verification. Test outsider rejection.
- [x] P7.3 Build optional join, leave, mute, deafen and speaker status. Verify permission denial, track disposal, rematch continuity and playable cards on call failure.
- [ ] P7.4 Run three-person audio trials on physical devices and different networks, including forced relay if approved. Document background limitations and connection failures.

### P7.1 checkpoint on 2026-12-26

Club lobby and table chat use separate authenticated sockets. Messages are plain text with emoji, timestamps and unread badges while the channel is mounted. The chat dialog opens at the side on desktop and at the bottom on narrow screens. History stays in server memory only.

- `pnpm check` passed 48 tests, including chat isolation, text limits, deduplication and rate and retention bounds.
- `pnpm test:club` passed both cases in 20.01 s. Verified lobby delivery, unread reset, text rendering of HTML, private table isolation, rejection of the seventh rapid message, and a mouse drag during an incoming message with selection and version preserved. Four isolated Chrome profiles used a 375 px viewport. Physical devices remain unverified.

### P7.2 and P7.3 checkpoint on 2026-12-26

The authenticated lobby connection carries table-scoped signaling across rematches. Direct audio is optional. Each browser has two peer connections in a full call. The caller can mute capture, silence incoming audio or leave. Speech indication uses local audio analysis. The hosted trial now uses owner-approved Cloudflare STUN. No relay credentials are configured. Relay support remains conditional on cost verification and authorization.

- `pnpm check` passed all 48 tests and type checks. `pnpm test:club` passed both integration tests in 28.82 s. Chrome used simulated audio devices. Verified six inbound audio streams via WebRTC packet counters across three profiles, outsider denial, simulated permission denial and retry, two participants retaining their calls across a rematch, mute, deafen, closed peer connections and stopped tracks. Card play and recovery continued after leaving voice.
- Injecting a failed connection event caused the offerer to negotiate a new ICE generation and return to connected state. This is a browser test on one machine. It does not establish cross-network reliability, real speech quality, mobile background behavior or relay operation.

## Phase 8 · Release validation · IN PROGRESS

- [x] P8.1 Produce a single-origin production build. Verify no dev identities, private snapshots, secrets or debug tools ship. Recheck quotas, budgets and region choices.
- [x] P8.2 Write `docs/DEPLOYMENT.md` with migration, backup, restore and rollback procedures. Prove recovery on isolated data and after service suspension.
- [ ] P8.3 Run 18 clients at six independent tables, including long sessions and varied Serbia/US latency and packet loss. Report responsiveness, memory, duplicates, isolation, usage and restart behavior.
Temporary HTTPS trial verified in desktop Chrome at 375 and 1366 px with active service worker and no installability errors. Permanent free hosting and physical device validation remain pending.

- [ ] P8.4 Verify the existing private repo and CI, then configure a free provider trial only with explicit authorization. Verify TLS, database access, cold starts, redacted diagnostics and zero-cost safeguards.
- [ ] P8.5 Run full regression, privacy checks and several real nine-deal matches including US players, phones, refresh and network loss. Resolve critical defects before acceptance.
- [ ] P8.6 Obtain explicit release approval. Deploy only within that approval, verify invitation flow and recovery, and document user guidance and observed usage.

### P8.4 public trial on 2026-12-26

- Render deployed `7b83e9d`. The hosted bundle matched the tested filename and `pnpm test:host` passed in 6.96 s. Authenticated lobby behavior was tested locally.
- Club directory and invitations: members can see active tables, click to join and manage their own invitations. Hosts can remove a guest before start. Fixed the pressed-button transform after Chrome exposed missed clicks on the table heading. `pnpm check` passed 50 tests in 11.55 s. `pnpm test:club` passed both cases in 34.56 s including replacement, stale and unauthorized removal rejection, full table rejection, member invite redemption and issuer isolation. `pnpm test:load` passed in 80.67 s with 18 clients seeing six rosters, no isolation violations and 72 retries. Verify on physical phones next.

- Render deployed `73fd1e5` after nine minutes without a move in the unfinished match. `pnpm build` passed in 7.22 s. The public bundle filename matched the local build and `pnpm test:host` passed in 6.71 s.
- Hosted feedback update: direct STUN and per-peer playback, pending chat and live previews, 5.2-second final play, active player pointer and exact card backs. `pnpm check` passed 50 tests in 19.59 s. `pnpm test:club` passed two cases in 52.28 s including simulated inbound playback, speaker mute and chat during drag. `pnpm test:e2e` passed 18 cases in 3 min 33 s. After correcting card spacing, `pnpm test:e2e --grep 'full house|all controls'` passed 13 cases in 50.92 s including two simulated opponent views of a final full house. Verify audible speech and chat latency across real networks next.

- Deployed f9492ad to clarify club enrollment from private table links. After starting local PostgreSQL, `pnpm test:club` passed both cases in 33.66 s including wrong-link feedback and joining readiness after signup. `pnpm check` passed 50 tests in 15.74 s. Hosted Chrome verified the new guest message at 375 px with a dummy fragment and `pnpm test:host` passed in 5.86 s. Next verify real friend onboarding on phones.

- Private GitHub CI passed on 9c61395. Local main and origin/main point to 1e4c5e2. `pnpm build` passed in 7.09 s and `pnpm check` passed 50 tests in 12.87 s with Node 24.24.0 and pnpm 11.29.1.
- Both accounts connected. The existing Neon Free Kinezi project in Frankfurt had zero user tables before deployment. The owner selected My Workspace for Render Free. No services or Blueprints were listed. Payment method status is unavailable through the connector.
- Manual deploy to https://kinezi-club.onrender.com is live with automatic deploys disabled. Neon reported eight public tables and one migration table. After sandboxed Chrome failed to launch, `APP_ORIGIN=https://kinezi-club.onrender.com pnpm test:host` passed outside the sandbox in 7.37 s (4.73 s test). Provider sleep, account usage, latest remote CI and physical play remain unverified.
- Neon confirmed one owner before and after redeployment with no active games at rollout. Render reported live without KINEZI_OWNER_TOKEN. The same hosted Chrome check passed again in 6.73 s (4.10 s test). Authenticated device continuity remains untested.
- Both club integration cases passed in 25.89 s with simulated native sharing of invitation and table links. Physical share sheets remain unverified. Recovery codes retain copy only.
- The temporary HTTPS endpoint passed `pnpm test:host` in 3.58 s in desktop Chrome including anonymous HTTP and socket denial, PWA activation, offline notice and two viewport widths. Repeat on the assigned Render origin before sharing. Confirm cold start, owner enrollment and real mobile play separately.

### P8.1 and P8.2 local checks on 2026-12-26

- Separated trial registration and local-only copy from the club bundle. `pnpm build` verified the asset list and known development markers. `pnpm test:release` passed in 2.88 s against a disposable schema with injected HTTPS-origin requests. Checked first owner setup, replay rejection, wrong origin and host, access restrictions, static files and restart without setup credentials.
- `pnpm check` passed 49 tests. The restart rehearsal passed in 14.26 s, all 18 browser checks in 1.5 min and both club integration cases in 33.25 s. The [release guide](docs/DEPLOYMENT.md) records the initial free-plan and Frankfurt region review.
- `KINEZI_LOCAL_DB=1 pnpm test:db` passed in 3.11 s with two isolated schemas. Verified encrypted backup, wrong key, overwrite denial, transactional rollback on a forced ninth-deal insert failure, empty-target enforcement, exclusion of sessions and invitations, history, standings, hands, receipt replay and independent continued play.
- `pnpm test:cold` passed in 4.57 s. A disposable PostgreSQL 17 cluster stopped, started again and recovered a saved hand with duplicate protection. This locally rehearses the recovery steps. Actual provider suspension, proxy behavior, external TLS, account limits and deployment remain unverified. No provider resources created.


### P8.3 initial load rehearsal on 2026-12-26

The first six-table run failed a control assertion during concurrent joins. Publishing now waits for each socket to bind to a seat. `pnpm test:load` then completed in 73.19 s with 18 simulated players, 36 connections and six independent nine-deal games. The server instance was recreated after four deals. The test compared each returning hand and version, seat ownership, table chat isolation and final results. It found zero violations, 2,532 action rows and 162 score rows after 72 repeated requests. Both club integration tests passed again in 29.48 s after the fix.

The 95th percentile move acknowledgement times were 67 ms and 173 ms with respective synthetic round-trip delays of 30 ms and 150 ms. All clients and the server shared one process with RSS of 228 MiB at baseline and 290 MiB peak. Inbound client events measured 18,521,440 JSON bytes. These measurements exclude audio, database traffic and protocol overhead. Long sessions, packet-level loss and actual Serbia to US conditions remain open.

## Owner involvement estimate

Hands-on review and testing only, excluding engineering time, waiting and other players' time. Estimates assume one review cycle per phase. Total remaining owner effort is roughly **8–15 hours**.

| Phase | Owner time | Activity |
| --- | --- | --- |
| 3 | 1–2 h | Three-player trial |
| 4 | 1–2 h | Invitations, recovery, abandonment and device switches |
| 5 | 1–2 h | Phones, install and updates |
| 6 | 30–60 min | Verify scores, history and rematch |
| 7 | 1.5–3 h | Audio and network trials |
| 8 | 3–5 h | Provider approval, real matches, restore and acceptance |
