# KINEZI — Chinese Poker Online
## Project Specification (v2, rules confirmed)

**Type:** Private, real-time, turn-based multiplayer card game
**Users:** 30–40 invited friends (2 in the USA, the rest in Serbia)
**Players per table:** exactly 3
**Match:** 9 deals
**Platform:** Responsive web app + PWA first. Native mobile apps only later, if needed (same codebase, e.g. via Capacitor).
**UI language:** English first, Serbian later (keep all UI strings in one translation file from day one).
**Development:** AI-assisted (Claude Code), phase by phase, tests first for the game engine.

> All game rules in section 2 are **confirmed by the players**. The AI agent must implement them exactly and must not invent, simplify or reinterpret anything. Anything not covered here is listed in section 9 (Open questions) and must not be guessed.

---

## 1. Product principles

1. Rule correctness comes before everything else.
2. Reliability comes before visuals.
3. Free card arrangement with drag-and-drop is a core feature.
4. Desktop and mobile browsers are both first-class from day one.
5. The server is the single authority for game state and rules.
6. A player who disconnects can always come back to the same game.
7. Keep the system simple: this is a game for a group of friends, not a commercial platform.

**MVP includes:** invite-only accounts, private rooms (tables), full rules, 9-deal match, real-time play, drag-and-drop hand, scoring and match history, reconnection, basic player stats, PWA install.

**MVP excludes:** money/payments, public matchmaking, tournaments, chat (beyond maybe a few quick emoji reactions later), AI opponents, deck/table themes, native apps.

---

## 2. Game rules (authoritative)

### 2.1 Deck

- 48 cards. No jokers, **no 3s**.
- Ranks, weakest → strongest: `4 5 6 7 8 9 10 J Q K A 2`
- Suits, weakest → strongest: `♥ Hearts < ♦ Diamonds < ♠ Spades < ♣ Clubs`
- Weakest card: 4♥. Strongest card: 2♣.
- Every card has a unique id. Rank and suit are stored separately; display strings are never used in game logic.

### 2.2 Seating and turn order

- Exactly 3 seats. Play goes **counter-clockwise**.
- Seat order is fixed for the whole match.

### 2.3 Dealing

- Server creates the 48-card deck, shuffles it with a cryptographically secure RNG, and deals 16 cards to each player.
- Invariant: all 48 cards dealt, no duplicates, no missing cards.
- The "dealer" rotates counter-clockwise each deal, so over 9 deals each player deals 3 times. Dealing is done by the server; the dealer is shown in the UI only for the feel of the game (it has no effect on rules).

### 2.4 Who starts a deal

- **Deal 1 of a match:** the player holding **4♥** starts, and their **first combination must include 4♥** (any valid combination containing it: single 4♥, pair of 4s, three 4s, four 4s, a kenta 4-5-6-7-8, a full house containing it, or a hearts flush containing it).
- **Deals 2–9:** the winner of the previous deal starts and may play **any** valid combination. The 4♥ rule no longer applies.

### 2.5 Valid combinations

Only these combinations exist:

| Cards | Combination | Definition |
|---|---|---|
| 1 | Single | any card |
| 2 | Pair | 2 cards of the same rank |
| 3 | Three of a kind | 3 cards of the same rank |
| 4 | Poker (four of a kind) | all 4 cards of one rank |
| 5 | Kenta (straight) | 5 consecutive ranks, mixed suits allowed, **2 not allowed** |
| 5 | Full house | three of a kind + a pair |
| 5 | Flush | 5 cards of the same suit, any ranks |

Explicitly **not** valid: two pairs, four of a kind + a kicker, straights shorter or longer than 5, any combination of 6+ cards, any other card count.

Kenta details: valid kentas are 4-5-6-7-8 up to 10-J-Q-K-A (7 possibilities). 2 can never be in a kenta, and there is no wrap-around.

If 5 cards are both a kenta and a flush (same suit, consecutive), they are a **Flush**. There is no separate straight flush / royal flush category and no bonus.

2s may be used in every combination except a kenta (as the triple or the pair of a full house, in a flush, and so on).

### 2.6 Comparing combinations

**Responding rule:** a response must have **the same number of cards** as the combination on the table.

- For 1, 2, 3 and 4 cards: the response must be the **same combination** and stronger.
- For 5 cards: any 5-card combination may answer another, using the order
  **Kenta < Full house < Flush**
  (any full house beats any kenta, any flush beats any full house or kenta, and within the same category the stronger one wins).

Poker (4 cards) can only be beaten by a stronger poker. It is **not** a bomb and cannot beat or be beaten by any other combination.

Strength within a category:

| Combination | Compare by |
|---|---|
| Single | rank; if same rank, suit |
| Pair | rank; if same rank, the strongest suit within each pair |
| Three of a kind | rank (same-rank tie is impossible with one deck) |
| Poker | rank |
| Kenta | highest card's rank; if equal, highest card's suit |
| Full house | rank of the three-of-a-kind only (pair and suits are irrelevant; a tie is impossible) |
| Flush | highest card's rank; if equal, highest card's suit |

Examples: 8♣ beats 8♠. 2♥ beats A♣. Pair 5♥5♣ beats 5♦5♠. Full 2-2-2 + 4-4 beats A-A-A + K-K. Kenta 5…9 beats kenta 4…8.

### 2.7 Turn flow inside a deal

- The player in control (**leader**) must play a combination. The leader **cannot** say "dalje" (pass).
- Then, counter-clockwise, each player either:
  - plays a stronger valid response, or
  - says **"dalje"** (pass). Passing is always allowed for a responder, even if they could beat the combination.
- Saying "dalje" does **not** remove a player from the trick. When the turn comes back to them, they may play again.
- The trick ends when, after the last played combination, **both other players say "dalje" one after another**. The player who made the last play takes control, becomes the leader, and may start any new combination (any type, any size).

Example A: A plays a pair → B dalje → C plays a stronger pair → A dalje → B plays an even stronger pair (allowed) → C dalje → A dalje → B leads.
Example B: A plays a pair → B dalje → C dalje → A leads again with anything.

### 2.8 End of a deal and scoring

- A player wins the deal **immediately** when they play their last card(s). No one responds.
- Winner gets **0 points**. Each other player gets **1 point per card left in hand**.
- No multipliers, no penalty bonuses of any kind.

### 2.9 Match

- 1 match = **9 deals** (3 "rounds" of 3 deals in practice; nothing changes between rounds).
- Total score = sum over all 9 deals. **Lowest total wins.**
- If two or three players share the lowest total, the result is a **draw** between them.

---

## 3. UX / UI

### 3.1 Look

Clean and minimal: dark neutral background, simple dark-green table, standard readable cards, small avatars, clear active-player highlight, subtle CSS transitions. No casino decoration, no heavy animation.

### 3.2 Table screen

- Three seats, laid out counter-clockwise with the local player at the bottom.
- For each opponent: name, avatar, card count, "dalje" indicator, active-turn highlight, connection status (online / reconnecting).
- Center: the current combination on the table, who played it, and its type ("Full house, 9s").
- Header: deal number (x / 9), current dealer, running scores.
- Bottom: own hand + controls.

### 3.3 Hand and drag-and-drop (critical)

- Cards are **not** auto-sorted after dealing (optional "sort" buttons — by rank / by suit — that the player presses manually are fine).
- Drag any card to any position, including between two cards; reorder all 16 freely.
- Tap/click to select; selection may be non-adjacent; tap again to deselect.
- The player may rearrange cards at any time, including during other players' turns.
- After playing, the remaining cards keep their order.
- Hand order and selection are **local UI state only**: never sent to the server, never affect rules. Persist the order in localStorage per deal so it survives refresh/reconnect.
- Use **dnd-kit** (mouse + touch sensors, with a small activation delay/distance so a tap selects and a drag moves). Prevent page scroll while dragging.

### 3.4 Controls

- **IGRAJ / PLAY** — enabled only on your turn and when the selection is a valid combination that beats the table (or is a valid lead; on deal 1 the first lead must contain 4♥).
- **DALJE / PASS** — enabled only on your turn when you are not the leader.
- Live feedback under the hand: "Selected: Kenta to 10 — beats table ✓" or "Not a valid combination".
- Final validation is always on the server.

### 3.5 Mobile

- Must be fully playable on a phone. 16 cards do not fit in one readable row in portrait, so the hand uses **two overlapping rows** in portrait (or a single row in landscape). The player can drag cards between rows.
- Large Play / Dalje buttons, no horizontal page scroll, no accidental scrolling during drag.
- Installable as a PWA (home-screen icon, full screen).

### 3.6 Lobby

- Log in → list of my open tables + "Create table".
- Create table → invite link/code → 3 seats → everyone presses Ready → host starts the match.
- Match end screen: per-deal score table, totals, winner/draw. Saved to history.

---

## 4. Technical stack

**One language (TypeScript) end to end, so the rules engine exists exactly once** and is shared by the server (authoritative validation) and the client (live preview of combinations).

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces |
| Game engine | `packages/engine`: pure TypeScript, no I/O, no framework |
| Server | Node.js + Fastify + Socket.IO (built-in reconnection, rooms, acks) |
| Database | PostgreSQL + Drizzle ORM (or Prisma) with migrations |
| Frontend | React + Vite + TypeScript (strict) + Tailwind + dnd-kit + Zustand |
| PWA | vite-plugin-pwa |
| Tests | Vitest (engine, server), fast-check (property tests), Playwright (E2E, incl. mobile viewport) |
| Deploy | Docker Compose on one VPS: Caddy (HTTPS) + server + Postgres; daily DB backup |

No Redis, no Kubernetes, no microservices. One Node process easily handles 40 users and ~13 tables.

### 4.1 Repository layout

```text
kinezi/
├── packages/
│   └── engine/            # cards, deck, combinations, compare, state machine, scoring
│       ├── src/
│       └── test/
├── apps/
│   ├── server/            # auth, rooms, socket handlers, persistence
│   └── web/               # React app
├── docs/
│   ├── GAME_RULES.md      # = section 2 of this spec
│   ├── PROTOCOL.md        # socket events and payloads
│   └── DEPLOYMENT.md
├── docker-compose.yml
├── .env.example
└── PROJECT_SPEC.md        # this file
```

---

## 5. Game engine design

Pure functions, deterministic, no network or database:

```ts
type Suit = "hearts" | "diamonds" | "spades" | "clubs";   // weakest → strongest
type Rank = 4|5|6|7|8|9|10|11|12|13|14|15;                 // 11=J … 14=A, 15=2
type Card = { id: string; rank: Rank; suit: Suit };

type ComboType = "single" | "pair" | "triple" | "poker" | "kenta" | "full" | "flush";
type Combo = { type: ComboType; cards: Card[]; size: 1|2|3|4|5; strength: number[] };

detectCombo(cards): Combo | null
beats(candidate: Combo, onTable: Combo): boolean
legalAction(state, playerId, action): Result<void, RuleError>
applyAction(state, action): GameState                // returns new state
viewFor(state, playerId): PlayerView                 // hides other hands
```

Note: internally the rank `2` is stored as `15` so ordering is a plain number comparison. Display maps 15 → "2".

State (per table): seats, hands, current deal number, dealer seat, leader seat, current turn seat, combination on table (+ who played it), consecutive passes count, `isFirstLeadOfMatch` flag (for the 4♥ rule), per-deal scores, totals, status, and a `version` number that increments on every accepted action.

States: `LOBBY → IN_DEAL → DEAL_FINISHED → (next deal | MATCH_FINISHED)`, plus `PAUSED` while a player is disconnected (see 6.3).

---

## 6. Multiplayer

### 6.1 Server authority

- The server shuffles, deals, owns all hands, validates every action, advances turns, scores and stores results.
- Clients only send intentions: `play {cardIds, actionId}` and `pass {actionId}`.
- The server never sends another player's cards; each client gets its own `viewFor` payload. This is covered by an automated test that inspects payloads.

### 6.2 Consistency

- Each table processes actions strictly one at a time (an in-memory queue per table).
- Every action has a client-generated `actionId`; duplicates are ignored.
- Every state broadcast carries `version`; clients drop anything older than what they have.
- After every accepted action, the full table state (JSON snapshot) is written to Postgres. On server restart, active tables are loaded back from the latest snapshots. An append-only action log is also stored (for history, debugging and a future replay/simulator).

### 6.3 Disconnects and reconnection

- The game is live with **no move timer**.
- If a player disconnects, their seat is kept, the other two see "reconnecting…", and the game simply waits for them (if it was their turn).
- On reconnect (refresh, network switch, reopened browser, another device) the player gets the full current view and their saved hand order.
- The host can end an abandoned match; it is saved as "abandoned" (no winner).

### 6.4 Latency (USA ↔ Serbia)

- Host the server in Central Europe (e.g. Hetzner Falkenstein/Nuremberg, or a Vienna/Frankfurt VPS). Most players are in Serbia; US players will have roughly 100–150 ms round-trip, which is imperceptible in a turn-based game.
- Everything that must feel instant (dragging, selecting, combination preview) runs locally in the browser and never waits for the network.
- Payloads are tiny (one table state is a few KB), so there is no bandwidth concern.

---

## 7. Data model (initial)

- **users**: id, username, password_hash, avatar, created_at, last_login_at
- **invites**: code, created_by, used_by, expires_at
- **tables**: id, invite_code, host_user_id, status, created_at
- **table_seats**: table_id, seat (0–2), user_id
- **matches**: id, table_id, status (active/finished/abandoned), state_snapshot (JSONB), version, started_at, finished_at
- **match_actions**: match_id, version, user_id, action (JSONB), created_at
- **deal_results**: match_id, deal_number, winner_user_id, points per player

Auth: invite-only registration (an existing user generates an invite link), username + password, httpOnly session cookie, also checked on the socket handshake.

---

## 8. Testing (proportionate)

**Engine — exhaustive and strict (this is where bugs would hurt):**
- Deck: 48 unique cards, no 3s, 16/16/16 deal, nothing lost or duplicated.
- Every combination type: valid and invalid cases (two pairs rejected, 4+1 rejected, kenta with 2 rejected, A-2 wrap rejected, same-suit sequence → flush).
- Comparisons: all rules in 2.6, including the full 5-card cross-category order, and poker vs. anything else (never comparable).
- Exhaustively compare all singles and all pairs; property tests (fast-check) for random combinations.
- Turn flow: leader cannot pass; pass-then-play-again; two passes give control to the last player; examples A and B from 2.7.
- Deal 1: first lead without 4♥ is rejected; deals 2–9 have no 4♥ requirement; previous deal winner leads.
- Scoring: winner 0, others = cards left; 9 deals; lowest total wins; ties are draws.
- Simulation: play thousands of random complete matches with random legal moves and check invariants (card conservation, no illegal state, match always ends correctly).

**Server:** three socket clients play a full match; hidden-card leak test; wrong-turn / not-owned-card / replayed-action rejected; reconnect mid-turn; server restart mid-deal.

**Frontend:** Playwright on desktop and mobile viewports: select, multi-select, drag-reorder, play, pass, refresh keeps hand order.

**Before going live:** a few complete real matches on a staging deployment with the US players included.

---

## 9. Open questions (do not guess)

1. Does a player who leaves the room voluntarily (not a network drop) get the same treatment as a disconnect, or can others vote to end the match?
2. Should individual statistics count deals won, average points per match, matches won — or something else?
3. Is any in-game communication wanted in MVP (e.g. 4–6 quick emoji reactions)?

---

## 10. Roadmap

| Phase | Deliverable |
|---|---|
| 0 | Repo setup, this spec, `docs/GAME_RULES.md` |
| 1 | `packages/engine` complete with full tests and random-match simulation |
| 2 | Web UI prototype against a local fake game (hot-seat, 3 players in one browser): table, hand, dnd, controls, mobile layout |
| 3 | Server: auth, invites, tables, sockets, persistence, reconnection — 3 real players |
| 4 | Match history, scores screen, stats, PWA install |
| 5 | Deploy to VPS (staging), real test matches with US players, fixes, go live |

---

## 11. Instructions for the AI coding agent

1. Read this whole file before writing code. Work one phase at a time; do not build engine, server and UI at once.
2. Never invent or change game rules. If something is unclear, stop and ask.
3. The engine is the only place rules exist. Server and UI import it; they never re-implement rules.
4. Write tests together with the code. A feature is done only when its tests pass.
5. Before each phase: state the plan, affected modules and acceptance criteria. After each phase: run all tests, report results, update docs, commit.
6. Keep dependencies minimal. No Redis, Kubernetes or extra services without a written reason.
7. Strict TypeScript, no `any` without justification, small focused functions.

**First prompt for Claude Code:**

> Read PROJECT_SPEC.md completely. Act as a senior game-systems engineer. Do not build the app yet. (1) List anything in the rules you find ambiguous or contradictory. (2) Propose the engine's domain model and state machine in detail. (3) Propose the socket protocol (docs/PROTOCOL.md). (4) Set up the pnpm monorepo skeleton. Then stop and wait for my review before implementing Phase 1.
