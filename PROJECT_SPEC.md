# KINEZI product specification

## Hosted club override, 2026-12-27

This supersedes earlier invitation, recovery, table creation and direct-only voice requirements. The owner requested a fresh, trust-based club. POST /api/v1/login accepts only a name. NFKC normalization, whitespace cleanup and lowercasing determine the unique player lookup. The HttpOnly kinezi_name cookie contains the normalized name, with no authentication secret. Any visitor can assume any identity, including host privileges and access to that player's hand. Never restore legacy profiles into this public mode.

The Serbian lobby lists active tables and one virtual empty table. Selecting it creates a three-seat table and assigns the first seat to its host. A sole remaining client inherits control. Voice uses WebRTC first and supports an opt-in call with automatic or manual Socket.IO fallback for joined peers. No audio is stored. Reserve up to 500,000,000 bytes per UTC month for forwarding across restarts. The service worker activates updated assets immediately.


**Active scope · 2026-12-26 · Phase 8 release validation.** [PLAN.md](PLAN.md) tracks delivered work. This document describes the target product. [RULES.md](docs/RULES.md) governs gameplay. [DECISIONS.md](docs/DECISIONS.md) separates confirmed requirements from proposals.

The local club supports owner setup, invitation redemption, persistent sessions, sign-out and device recovery. Members can invite new members, create club tables, join from the lobby or by link, resume a saved match and vote to end it without a winner when one player is offline. Both connected players must agree.

## First usable outcome

Three invited friends can complete a private, server-validated match of nine deals in independent browser sessions. Each sees their own cards and the same public table. Test this early with restricted development identities. A release also requires durable recovery, private club access and real-device acceptance.

The club serves about 15–20 friends, mainly in Serbia with players in the US. Design and test for six simultaneous full tables, 18 seated players, with remaining members in the lobby. Mobile first. Open a shared link directly from a messenger, with optional installation. English copy lives in one catalog ready for Serbian.

## Four views

| View | Required experience |
| --- | --- |
| Lobby | Enter with a private invitation. Show online friends, open and playing tables, return to one's match, recent results, lobby chat and create/join/copy link actions. Never reveal private table data to non-members. |
| Table | Exactly three seats. Provide ready/unready, start with all three ready, live game, scores, member chat, optional call and rematch with the same people. Preserve seats through interruptions. |
| Leaderboard | Compare completed results within the club using simple totals and averages. Keep unfinished and abandoned matches out. |
| Profile | Show username, avatar or initials, basic statistics, recent results and access to session/recovery controls. |

**Entry and recovery.** A new member redeems a revocable club link, chooses a unique normalized username and optionally chooses an avatar or color. Members can see active tables and their seated names. Hosts can remove guests before play. A separate optional table link requires club membership. Restore valid sessions automatically using opaque, revocable HttpOnly cookies. Support private recovery codes shown once and rotated on use. A name alone proves nothing. Use server-generated IDs, validation, rate limits and minimal owner controls for invitations and revocation. No account passwords, email or OAuth.

**Scoring.** Randomly select the first dealer. Wait for Next deal between deals. Show deal x/9, grouped score rows, each three-deal subtotal, running totals and final winner or draw. Offer rematch without losing the previous result. Derive matches played, sole wins, draws involving the player, win percentage, deals won, average penalty points per completed match and recent results from finished matches. Display no percentage or average without a denominator. Advanced analytics can wait.

## Table and hand

Use [the practice prototype](docs/original/Kinezi.html) as a visual and behavioral reference. Preserve the dark neutral surround, deep green felt, legible light cards, restrained warm highlight, raised selection and immediate feedback. Favor CSS and lightweight SVG, minimal motion, high contrast and a clear focus state. Keep controls usable with large type, touch, mouse, trackpad and keyboard. Do not rely on color alone.

- Seat yourself at bottom, next player upper right, third upper left. Show names, initials or avatars, remaining counts, scores, turn, passes, connection and call state, current dealer and deal. Center the current play, type and author.
- Deal in random order. Tap or click to toggle any cards, including non-adjacent ones. Clear without playing. Show the current shape and a specific reason for invalid selections. No unsolicited strategy hints.
- Drag freely to any position, including between rows and while others act. Distinguish a tap from a drag, indicate the insertion point, prevent scroll during active drag and support cancellation. Never submit a move on reorder. Offer explicit rank and suit sorts. Group moves, spacing and undo are later enhancements.
- Keep survivors in order after play. Store only local card ordering per player, match and deal. Reconcile with the server hand, discard stale entries, append missing cards in dealt order, handle unavailable storage and clear obsolete keys on logout or completion. A new device starts from its own available order. Selection stays local and ephemeral.
- Prefer two rows of eight overlapping cards in phone portrait, one row when width permits. Keep ranks and suits visible, with no horizontal page scroll. On short landscape screens keep the active play, hand and primary controls visible together.
- Provide Play, Pass, Clear, Sort, Scoreboard, Join Voice and Chat. Only allow legal Play or Pass on one's turn. Disable repeat submission until resolved. Keep rearranging and previewing during network delay. Only a committed server view changes hand membership, turn or scores.

## Reliability and privacy

Only the server decides seating, deals, legal actions, outcomes and final scores. Follow [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [PROTOCOL.md](docs/PROTOCOL.md). A versioned snapshot and action record must survive restart together. Support lost acknowledgements, retries, duplicate tabs, simultaneous requests, tab closure, refresh, network changes and device recovery. One controlling connection per player and table, with explicit takeover. Keep waiting for a missing player's turn indefinitely unless a verified abandonment decision ends the match. No move timer, substitute or automatic pass. Other seats can still act before that turn.

Never send hidden hands to opponents or the lobby. No sensitive payload logging or caching. Scope every action, chat message and signaling exchange to authorized participants. Use same-origin HTTPS and secure sockets in production.

## Communication

**Chat.** Separate lobby and table channels with names, timestamps, unread counts, text and emoji. Collapsible desktop panel and mobile sheet. Bound history and message length, rate-limit and render as text. Optional quick reactions. Incoming chat must preserve drag and selection.

**Call.** A table-only, optional audio call with join, leave, mute, deafen, status and active speaker indicators. Ask for microphone permission only on interaction. Use browser echo cancellation, noise suppression and automatic gain when available. Maintain across deals and rematches where practical. Handle denial, reconnection, ICE failure, simultaneous negotiation and disposal of tracks. Never record, store or relay audio through the game server. Voice failure leaves gameplay intact. No promise of background audio on mobile.

## Delivery and quality

- Support Android Chrome, iPhone Safari, desktop Chrome, Safari and Edge, plus modern Firefox where practical. Test portrait, landscape, safe areas and refresh on real devices.
- PWA with responsive viewport, icons, standalone manifest and versioned static asset caching. Never cache API responses, socket traffic, credentials or game snapshots. Show reconnecting/offline state and block submissions while offline. No offline multiplayer. Defer updates and reloads through active matches.
- Aim for smooth dragging near 60 FPS on ordinary phones. Profile renders, initial bundle and frame timing. Load voice on demand. Avoid polling and unnecessary socket messages. Measure end-to-end turn latency and server processing separately under Serbia/US conditions. No timing guarantees before measurement.
- Require exhaustive and property-based rules checks, seeded simulation, private payload verification, restart and recovery, browser tests, six simultaneous tables and real matches before release. See phase acceptance checks in [PLAN.md](PLAN.md).
- Target zero recurring cost. No paid services or public launch without permission. Free hosting can suspend or cold-start. Validate actual quotas, usage and restore capability before release.

## Outside this release

Public accounts, public matchmaking, gambling or payments, advertising, tournaments, public spectators, native stores or apps, production bots, runtime AI, custom media servers, complex ratings or administration, and large-scale distributed infrastructure are outside scope.
