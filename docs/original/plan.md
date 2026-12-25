# KINEZI — Implementation Plan

> This file is the **single source of truth for project progress**.
> Any LLM or human joining the project must read it first, follow the protocol in section A, and keep it up to date.
> Game rules and architecture are defined in `PROJECT_SPEC.md`. This plan never overrides the spec.

---

## STATUS (update after every task)

| Field | Value |
|---|---|
| Current phase | Phase 0 — Setup |
| Current task | P0.01 |
| Tasks done | 0 / 160 |
| Last updated | 2026-11-28 by Claude (plan created) |
| Last green CI | — |
| Blockers | none |
| Waiting for owner | none |

Phase progress:

| Phase | Name | Tasks | Done | Estimate | Status |
|---|---|---:|---:|---|---|
| 0 | Setup & project management | 16 | 0 | 2–3 days | not started |
| 1 | Game engine | 40 | 0 | 1–2 weeks | not started |
| 2 | Web UI prototype (hot-seat) | 29 | 0 | 2–3 weeks | not started |
| 3 | Multiplayer server | 40 | 0 | 2–3 weeks | not started |
| 4 | History, stats, PWA | 10 | 0 | ~1 week | not started |
| 5 | Deployment, staging, launch | 25 | 0 | 1–2 weeks | not started |

Estimates assume ~10 h/week of owner time with Claude Code. Total: ~90–120 h, ~2.5–3 months.

---

## A. Working protocol for every agent session (mandatory)

### A.1 Start of session
1. Read `CLAUDE.md`, `PROJECT_SPEC.md`, this file (`plan.md`), `docs/OPEN_QUESTIONS.md`.
2. Read the **last 20 entries** of `docs/LOG.md` and run `git log --oneline -15` and `git status`.
3. Run the full test suite (`pnpm test`) to confirm the starting point is green. If it is not green, the first job is to find out why and log it — do not start new work on a red build.
4. Pick the task: the one marked `[~]` (in progress), otherwise the first `[ ]` task in order whose dependencies are done. Never skip ahead across phases.

### A.2 During a task
1. Change the task marker to `[~]` and add `(started YYYY-MM-DD, <agent name>)`.
2. Before writing code, write a short plan into the log entry (what, which files, acceptance criteria).
3. Do only this task. If you discover extra work, add it as a new task (next free ID with a letter suffix, e.g. `P1.18a`) instead of doing it silently.
4. Never invent or change game rules. If a rule is unclear → add it to `docs/OPEN_QUESTIONS.md`, mark the task `[!]`, and stop.
5. Every non-obvious technical decision → one entry in `docs/DECISIONS.md`.

### A.3 End of task
1. Run lint, typecheck and all tests. A task is **done only when everything is green** and the task's acceptance criterion is met.
2. Mark the task `[x]` with `(done YYYY-MM-DD)`.
3. Update the **STATUS** table and the phase table at the top of this file.
4. Append a log entry to `docs/LOG.md` (template in Appendix B).
5. Commit: `P1.07: short description` (task ID first). One task = one commit (small related tasks may share one, list all IDs).
6. Push.

### A.4 End of session (even if the task is not finished)
1. Leave the task as `[~]`, and write in `docs/LOG.md` exactly where you stopped, what works, what does not, and the next concrete step.
2. Commit work in progress on a branch `wip/<task-id>` if tests are not green; never commit red code to `main`.
3. Update the STATUS table.

### A.5 Task markers
- `[ ]` not started
- `[~]` in progress
- `[x]` done
- `[!]` blocked (reason in LOG and in STATUS → Blockers)
- `[-]` cancelled (reason in LOG)
- **(OWNER)** = must be done or approved by the project owner, not by an AI agent.
- **GATE** = phase cannot be closed until this passes.

---

## Phase 0 — Setup & project management

- [ ] **P0.01 (OWNER)** Create a private GitHub repository `kinezi` and clone it locally.
- [ ] **P0.02** Add `PROJECT_SPEC.md` and `plan.md` to the repo root.
- [ ] **P0.03** Create `CLAUDE.md` in the root with the content from Appendix A.
- [ ] **P0.04** Create `docs/LOG.md` (header + first entry), `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md` (with the initial questions from Appendix D).
- [ ] **P0.05** Copy section 2 of the spec into `docs/GAME_RULES.md` (verbatim, this becomes the rules reference for tests).
- [ ] **P0.06 (OWNER)** Install Node 22 LTS, pnpm, Git, Docker Desktop. Record versions in the log.
- [ ] **P0.07** Initialise the pnpm workspace: root `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.editorconfig`, `.nvmrc`.
- [ ] **P0.08** Add `tsconfig.base.json` with `strict: true`, `noUncheckedIndexedAccess: true`.
- [ ] **P0.09** Add ESLint + Prettier; root scripts `lint`, `format`, `typecheck`, `test`.
- [ ] **P0.10** Create `packages/engine` skeleton (package.json, tsconfig, `src/index.ts`, Vitest config, one passing dummy test).
- [ ] **P0.11** Create `apps/server` skeleton (Fastify, `GET /health` → `{ok:true}`, one test).
- [ ] **P0.12** Create `apps/web` skeleton (Vite + React + TS + Tailwind), renders "Kinezi".
- [ ] **P0.13** GitHub Actions CI: install, lint, typecheck, test on every push and PR.
- [ ] **P0.14** Agent reads the spec and writes any remaining rule ambiguities into `docs/OPEN_QUESTIONS.md`.
- [ ] **P0.15 (OWNER)** Answer open questions; agent moves answers into `docs/GAME_RULES.md` and logs it.
- [ ] **P0.16 GATE** CI green on `main`, all docs present. Tag `v0.0.1-setup`.

---

## Phase 1 — Game engine (`packages/engine`)

Pure TypeScript. No network, no database, no React. Target coverage ≥ 95 %.

### 1A. Cards and deck
- [ ] **P1.01** Types `Suit`, `Rank` (4…15, where 11=J, 12=Q, 13=K, 14=A, 15=2), `Card {id, rank, suit}`; ordered constants `SUITS` (hearts<diamonds<spades<clubs) and `RANKS`.
- [ ] **P1.02** Card id format (e.g. `"4H"`, `"10S"`, `"2C"`), `cardId()`, `parseCard()`, `formatCard()` (15 → "2", symbols ♥♦♠♣). Tests: round-trip all 48.
- [ ] **P1.03** `createDeck()` → 48 cards. Tests: 48 cards, unique ids, 12 ranks × 4 suits, no rank 3, no joker.
- [ ] **P1.04** `Rng` interface; `cryptoRng` (Node/Web crypto) and `seededRng(seed)` (deterministic, for tests and simulations).
- [ ] **P1.05** `shuffle(cards, rng)` (Fisher–Yates). Tests: same seed → same order; result is a permutation.
- [ ] **P1.06** `dealHands(rng)` → 3 hands × 16. Tests: all 48 dealt, no duplicates, no missing card, across 1000 seeds.

### 1B. Card strength and combinations
- [ ] **P1.07** `compareCards(a, b)`: rank first, then suit. Exhaustive test over all 48×48 pairs (strict total order, 4♥ lowest, 2♣ highest).
- [ ] **P1.08** `Combo` type: `{type, size, cards, strength: number[]}`, plus `COMBO_TYPES` and the 5-card category order `kenta < full < flush`.
- [ ] **P1.09** `detectSingle`.
- [ ] **P1.10** `detectPair` (strength: rank, then highest suit in the pair).
- [ ] **P1.11** `detectTriple` (strength: rank).
- [ ] **P1.12** `detectPoker` (exactly 4 cards, all four suits of one rank; strength: rank).
- [ ] **P1.13** `detectKenta` (5 consecutive ranks, no 2, not all same suit; strength: highest rank, then its suit).
- [ ] **P1.14** `detectFull` (3+2; strength: rank of the triple only).
- [ ] **P1.15** `detectFlush` (5 same suit, any ranks, including consecutive ones; strength: highest rank, then suit).
- [ ] **P1.16** `detectCombo(cards)` dispatcher. Returns `null` for: empty, duplicates, 6+ cards, two pairs, four + kicker, three + single, any other non-combination.
- [ ] **P1.17** Tests for invalid inputs (one test per rejected shape listed in P1.16 and in spec 2.5).
- [ ] **P1.18** `beats(candidate, onTable)`: same size required; sizes 1–4 need the same type; size 5 uses category order then strength.
- [ ] **P1.19** Tests for `beats`: every example from spec 2.6; poker never vs. other types; full beats every kenta; flush beats every full; exhaustive single-vs-single and pair-vs-pair.

### 1C. Game state and turn flow
- [ ] **P1.20** `GameState` type: players/seats, hands, dealNumber (1–9), dealerSeat, leaderSeat, turnSeat, tableCombo, lastPlayedSeat, passesInRow, `mustInclude4H`, dealResults[], totals, status, version.
- [ ] **P1.21** Seat helpers: seats 0,1,2 in **counter-clockwise** order; `nextSeat(s) = (s+1) % 3`. Document in `docs/DECISIONS.md` that the next player is shown to the **right** of the current player.
- [ ] **P1.22** `Action` types (`play {cardIds}`, `pass`) and `RuleError` codes: `NOT_YOUR_TURN`, `CARD_NOT_IN_HAND`, `DUPLICATE_CARDS`, `INVALID_COMBINATION`, `DOES_NOT_BEAT`, `WRONG_SIZE`, `LEADER_CANNOT_PASS`, `MUST_INCLUDE_4H`, `DEAL_NOT_ACTIVE`, `MATCH_FINISHED`.
- [ ] **P1.23** `newMatch(playerIds, rng)`: deal 1, leader = holder of 4♥, `mustInclude4H = true`, dealer per `docs/DECISIONS.md` (cosmetic), version 0.
- [ ] **P1.24** `validateAction(state, seat, action)` → ok or `RuleError`.
- [ ] **P1.25** `applyPlay`: remove cards, set tableCombo and lastPlayedSeat, passesInRow = 0, clear `mustInclude4H`, version++, turn → next seat; if hand empty → end deal.
- [ ] **P1.26** `applyPass`: passesInRow++; when it reaches 2 → trick ends, lastPlayedSeat becomes leader with an empty table; otherwise turn → next seat.
- [ ] **P1.27** `finishDeal`: winner 0 points, others = cards left; push to dealResults; update totals; status `DEAL_FINISHED`.
- [ ] **P1.28** `startNextDeal(state, rng)`: dealNumber++, dealer rotates counter-clockwise, new hands, leader = previous winner, `mustInclude4H = false`. After deal 9 → status `MATCH_FINISHED`.
- [ ] **P1.29** `matchResult(state)`: totals, winners (all players sharing the lowest total → draw).
- [ ] **P1.30** `viewFor(state, seat)`: own hand + public info only (other players' card counts, never their cards).
- [ ] **P1.31** `legalPlays(state, seat)`: enumerate all legal plays (used by simulator, tests and later UI hints/AI).

### 1D. Engine tests and verification
- [ ] **P1.32** Turn-flow tests: spec examples A and B; leader cannot pass; a player who passed can play again; out-of-turn rejected; foreign cards rejected.
- [ ] **P1.33** 4♥ tests: first lead of deal 1 without 4♥ rejected; with 4♥ in each allowed shape accepted; no such rule in deals 2–9.
- [ ] **P1.34** Scoring and match tests: points, 9 deals, previous winner leads, draw with 2 and with 3 equal totals.
- [ ] **P1.35** Serialization: `GameState` → JSON → `GameState` round-trip (needed for DB snapshots).
- [ ] **P1.36** Property tests (fast-check): card conservation (hands + played = 48), no card in two places, hand shrinks by exactly the played count, pass never changes hands, scores never negative, finished deal/match rejects actions.
- [ ] **P1.37** Simulator script `pnpm sim --matches 10000 --seed X`: random legal moves, checks all invariants after every action, prints stats (avg points, deal lengths).
- [ ] **P1.38** Coverage report; reach ≥ 95 % lines/branches on the engine.
- [ ] **P1.39** CLI hot-seat game (`pnpm play`) in the terminal so the owner can test the rules without a UI.
- [ ] **P1.40 (OWNER) GATE** Owner plays several deals in the CLI and confirms all rules behave as in real life. Findings logged; fixes done. Tag `v0.1.0-engine`.

---

## Phase 2 — Web UI prototype (local hot-seat, no server)

The UI drives the real engine locally; 3 players share one browser.

### 2A. Foundations
- [ ] **P2.01** Web app structure: folders (`components/`, `game/`, `store/`, `i18n/`), React Router, Zustand store.
- [ ] **P2.02** Import `packages/engine` into the web app; verify dev and production builds.
- [ ] **P2.03** Design tokens in Tailwind config: dark background, green table, card sizes per breakpoint, accent colour.
- [ ] **P2.04** i18n setup: `t()` helper, `en.json` (all strings), empty `sr.json`.

### 2B. Components
- [ ] **P2.05** `PlayingCard`: face (rank + suit, red/black), back, selected state, disabled state. Pure CSS/SVG, no image assets needed.
- [ ] **P2.06** Dev page `/dev/cards` showing all 48 cards for visual check.
- [ ] **P2.07** `Table` layout: me at bottom, next player (counter-clockwise) on the right, the other on the left, center area.
- [ ] **P2.08** `PlayerSeat`: name, avatar/initials, card count, active-turn highlight, "dalje" badge, dealer mark, connection dot.
- [ ] **P2.09** `CenterPile`: current combination cards + label ("Full house — 9s", played by X).
- [ ] **P2.10** `Scoreboard`: deal x/9, totals, expandable per-deal table.

### 2C. Hand and drag-and-drop
- [ ] **P2.11** `Hand` static render: 16 cards, overlapping single row on desktop.
- [ ] **P2.12** Local hand-order store: array of card ids, keeps order when cards are removed, persisted to localStorage per (match, deal, player).
- [ ] **P2.13** Selection: tap/click toggles, non-adjacent selection, "clear selection" action.
- [ ] **P2.14** dnd-kit sortable hand with mouse sensor (distance threshold so click ≠ drag).
- [ ] **P2.15** Touch sensor (delay/tolerance), `touch-action: none` on cards, no page scroll during drag.
- [ ] **P2.16** Drag overlay and insertion indicator.
- [ ] **P2.17** Mobile portrait: two-row hand, dragging between rows (multiple sortable containers).
- [ ] **P2.18** Optional manual sort buttons (by rank / by suit). Never automatic.

### 2D. Game interaction
- [ ] **P2.19** Combination preview under the hand (uses engine `detectCombo` + `beats`): type, valid/invalid, beats table or not, 4♥ reminder on first lead.
- [ ] **P2.20** Controls: IGRAJ / DALJE buttons with correct enabled state; large touch targets on mobile.
- [ ] **P2.21** Hot-seat controller: local engine, "pass device to next player" screen that hides the hand between turns.
- [ ] **P2.22** Rule-error feedback (toast with the RuleError message).
- [ ] **P2.23** Deal-end panel (points this deal, "next deal").
- [ ] **P2.24** Match-end screen (per-deal table, totals, winner or draw).

### 2E. Quality
- [ ] **P2.25** Responsive check at 360×740, 390×844, 768×1024, 1366×768, 1920×1080 and phone landscape; fix overflow.
- [ ] **P2.26** Playwright tests: select, multi-select, drag-reorder, play, pass, refresh keeps hand order (desktop + mobile viewport with touch).
- [ ] **P2.27** Render performance: selecting or dragging must not re-render the whole table (memoization, React Profiler check).
- [ ] **P2.28 (OWNER)** Test on real phones (iPhone Safari, Android Chrome) and desktop; feedback list written to the log.
- [ ] **P2.29 GATE** All feedback items fixed or moved to backlog with owner approval. Tag `v0.2.0-ui`.

---

## Phase 3 — Multiplayer server

### 3A. Protocol and database
- [ ] **P3.01** `docs/PROTOCOL.md`: all socket events, payloads, error codes, `actionId` and `version` rules, reconnection flow.
- [ ] **P3.02 (OWNER)** Review and approve the protocol.
- [ ] **P3.03** `packages/protocol`: shared TS types + zod schemas for every event.
- [ ] **P3.04** `docker-compose.dev.yml` with Postgres for local development.
- [ ] **P3.05** Drizzle ORM setup and migration tooling.
- [ ] **P3.06** Schema: `users`, `invites`, `sessions`.
- [ ] **P3.07** Schema: `tables`, `table_seats`, `matches` (with `state_snapshot` JSONB + `version`), `match_actions`, `deal_results`.
- [ ] **P3.08** First migration + seed script (owner account + initial invite codes).
- [ ] **P3.09** Config loader with zod validation; `.env.example`.

### 3B. Auth and tables (HTTP)
- [ ] **P3.10** Password hashing (argon2); register with invite code.
- [ ] **P3.11** Login / logout / `GET /me`; httpOnly, Secure, SameSite session cookie.
- [ ] **P3.12** Invite generation (logged-in users) with expiry and single use.
- [ ] **P3.13** Auth tests (wrong password, used invite, expired invite, no session).
- [ ] **P3.14** Table endpoints: create table, list my tables, join by invite code/link, leave seat before start.
- [ ] **P3.15** Basic rate limiting on auth and table endpoints.

### 3C. Real-time game
- [ ] **P3.16** Socket.IO attached to Fastify; session-cookie auth on handshake (reject if missing/invalid).
- [ ] **P3.17** Join table room; presence tracking per seat (online/offline) broadcast.
- [ ] **P3.18** Lobby events: ready / unready, host starts match.
- [ ] **P3.19** `TableManager`: in-memory map of active tables, **per-table serial action queue**.
- [ ] **P3.20** Start match: `newMatch` with `cryptoRng`, save snapshot, send each socket its own `viewFor`.
- [ ] **P3.21** Action handler: dedupe by `actionId`, validate with engine, apply, save snapshot + action row in **one transaction**, then broadcast per-player views with `version`.
- [ ] **P3.22** Ack/rejection replies with RuleError code.
- [ ] **P3.23** Deal end → next deal flow according to the answer to OQ-4 (`docs/OPEN_QUESTIONS.md`).
- [ ] **P3.24** Match end: save `deal_results`, final totals, status `finished`.
- [ ] **P3.25** Reconnect: client sends last known `version`; server sends the full current view.
- [ ] **P3.26** Disconnect: mark seat offline, notify others, game waits (no timer).
- [ ] **P3.27** Server restart recovery: load all active matches from snapshots at boot.
- [ ] **P3.28** Host can end an abandoned match (status `abandoned`, no winner).
- [ ] **P3.29** Structured logging (pino) with tableId, matchId, version; never log full hands at info level.

### 3D. Server tests
- [ ] **P3.30** Integration test: 3 socket clients play a full 9-deal match with random legal moves; all clients end with identical public state.
- [ ] **P3.31** Security tests: no other player's cards in any payload; out-of-turn rejected; foreign cards rejected; replayed `actionId` ignored; joining someone else's table rejected; socket without session rejected.
- [ ] **P3.32** Reconnect tests: disconnect during own turn, during other's turn, two tabs at once, server restart mid-deal.
- [ ] **P3.33** Concurrency test: simultaneous actions from two clients → exactly one accepted.

### 3E. Frontend networking
- [ ] **P3.34** Login and register-with-invite pages.
- [ ] **P3.35** Lobby: my tables, create table, copy invite link, join, ready, start.
- [ ] **P3.36** Socket client service: connection state, auto-reconnect, "reconnecting…" banner.
- [ ] **P3.37** Network game controller replacing the hot-seat controller (same UI components).
- [ ] **P3.38** Pending state: buttons disabled until ack; drop stale `version` updates.
- [ ] **P3.39** Playwright E2E with 3 browser contexts playing a full deal.
- [ ] **P3.40 (OWNER) GATE** 3 real devices on the local network play a full match, including refresh and Wi-Fi off/on. Tag `v0.3.0-multiplayer`.

---

## Phase 4 — History, stats, PWA

- [ ] **P4.01** Match history API + page (my matches, date, opponents, result).
- [ ] **P4.02** Match detail page (per-deal points).
- [ ] **P4.03** Player stats (per answer to OQ-2): matches played, wins, draws, average points per match, deals won.
- [ ] **P4.04** Profile: avatar (preset list or initials + colour), change password.
- [ ] **P4.05** PWA: manifest, icons, service worker caching static assets only (never game state).
- [ ] **P4.06** iOS specifics: apple-touch-icon, standalone mode, safe-area insets.
- [ ] **P4.07** Screen wake lock during a match.
- [ ] **P4.08** Serbian translation (`sr.json`) + language switch.
- [ ] **P4.09** Tests for history, stats and PWA installability (Lighthouse PWA check).
- [ ] **P4.10 GATE** All tests green. Tag `v0.4.0`.

---

## Phase 5 — Deployment, staging, launch

### 5A. Infrastructure
- [ ] **P5.01 (OWNER)** Choose VPS (Central Europe, e.g. Hetzner Germany) and record in `docs/DECISIONS.md`.
- [ ] **P5.02 (OWNER)** Buy domain; DNS records for `app.` and `staging.`.
- [ ] **P5.03** VPS hardening: non-root user, SSH keys only, firewall (22/80/443), automatic security updates, fail2ban.
- [ ] **P5.04** Install Docker + Compose on the VPS.
- [ ] **P5.05** Production Dockerfiles (server; web static build).
- [ ] **P5.06** `docker-compose.prod.yml`: Caddy, server, Postgres, volumes, healthchecks, restart policies.
- [ ] **P5.07** Caddyfile: automatic HTTPS, WebSocket proxy, compression, security headers.
- [ ] **P5.08** Secrets in server-side `.env` only; verify nothing secret is in git or the frontend bundle.
- [ ] **P5.09** Migrations run automatically on deploy.
- [ ] **P5.10** Deploy script (`scripts/deploy.sh`) or GitHub Action on tag; documented in `docs/DEPLOYMENT.md`.
- [ ] **P5.11** Daily `pg_dump` backup, 14-day retention, copy stored off the server.
- [ ] **P5.12** Restore test: restore a backup into staging and verify a match can continue.
- [ ] **P5.13** Uptime monitoring on `/health` with alert to the owner.

### 5B. Staging
- [ ] **P5.14** Deploy staging at `staging.<domain>`.
- [ ] **P5.15** Latency page `/ping` (shows round-trip time); US players measure and results are logged.
- [ ] **P5.16 (OWNER)** At least 3 full matches on staging including both US players, mixed phones and desktops; deliberately test refresh, network switch, closing the app.
- [ ] **P5.17** All bugs from staging logged as tasks (`P5.17a`, `P5.17b`, …) and fixed.
- [ ] **P5.18** Full regression: all unit, integration and E2E tests green.
- [ ] **P5.19 (OWNER) GATE** Owner approves release.

### 5C. Launch
- [ ] **P5.20** Production deploy at `app.<domain>`.
- [ ] **P5.21** Create invites for all players.
- [ ] **P5.22** Short user guide in Serbian (how to install the PWA, how to arrange cards, play, "dalje").
- [ ] **P5.23** First week: daily check of logs and errors; issues logged as tasks.
- [ ] **P5.24** Tag `v1.0.0`; update STATUS to "Live".
- [ ] **P5.25** Write `docs/RETROSPECTIVE.md` (what worked, what to improve) and move remaining ideas to the backlog.

---

## Backlog (not scheduled — only after v1.0.0 and with owner approval)

- Native iOS/Android wrapper (Capacitor) if the PWA is not enough.
- Quick emoji reactions at the table.
- Spectator mode.
- Strategy simulator (aggressive / defensive / damage-limitation) using `legalPlays` and the simulator.
- AI opponent for practice.
- Card deck and table themes.
- Hand replay viewer from `match_actions`.

---

## Appendix A — `CLAUDE.md` content (copy into the repo root in P0.03)

```markdown
# Kinezi — instructions for AI agents

Read before doing anything:
1. PROJECT_SPEC.md — product, rules, architecture (rules in section 2 are final).
2. plan.md — tasks, status and the working protocol (section A). Follow it exactly.
3. docs/OPEN_QUESTIONS.md — unresolved items. Never guess answers.
4. Last 20 entries of docs/LOG.md, `git log --oneline -15`, `git status`.

Hard rules:
- Never invent or change game rules. Unclear → OPEN_QUESTIONS.md, mark task [!], stop.
- Game rules live only in packages/engine. Server and web import it; never re-implement rules.
- One task at a time, in plan order. Extra work → new task with a suffix ID.
- A task is done only when lint, typecheck and all tests pass.
- After every task: update plan.md (marker + STATUS), append to docs/LOG.md, commit as "<TASK-ID>: description".
- Never commit red code to main. Never commit secrets.
- Keep dependencies minimal; no Redis/Kubernetes/extra services without an entry in docs/DECISIONS.md.

Commands:
- pnpm install | pnpm lint | pnpm typecheck | pnpm test
- pnpm sim (engine simulator) | pnpm play (CLI game)
```

## Appendix B — Log entry template (`docs/LOG.md`, newest at the bottom, append only)

```markdown
## 2026-11-29 14:32 CET — P1.07 — DONE
- Agent: Claude Code (model name)
- Plan: what was intended and acceptance criterion
- Changes: what was done
- Files: packages/engine/src/cards.ts, packages/engine/test/cards.test.ts
- Tests: `pnpm test` → 142 passed, 0 failed; coverage engine 97 %
- Decisions: none | see DECISIONS.md #D-005
- Problems / notes: …
- Next step: P1.08
```

Allowed result values: `DONE`, `IN PROGRESS` (session ended mid-task — describe exactly where), `BLOCKED` (reason + what is needed), `CANCELLED` (reason).

## Appendix C — Decision record template (`docs/DECISIONS.md`)

```markdown
## D-001 — 2026-11-29 — Next player is shown on the right
- Context: play goes counter-clockwise.
- Decision: seat (s+1)%3 is the next player and is rendered to the right of the current player.
- Alternatives considered: …
- Consequences: …
```

## Appendix D — Initial `docs/OPEN_QUESTIONS.md`

```markdown
# Open questions (owner answers, agent moves answers into GAME_RULES.md / DECISIONS.md)

- OQ-1: A player leaves the table on purpose (not a network drop) — same as a disconnect, or can the others end the match?
- OQ-2: Which statistics matter: deals won, average points per match, matches won, something else?
- OQ-3: Quick emoji reactions in MVP — yes/no?
- OQ-4: After a deal ends, does the next deal start automatically (e.g. after 5 s on the results screen) or when all 3 players press "Next"?
- OQ-5: Who is the dealer of deal 1 (cosmetic only — e.g. the host, or the player clockwise-before the 4♥ holder)?
```
