# KINEZI

A private three-player card game for friends. **The local club supports private multiplayer tables, saved matches and profile recovery.** Practice, Pass & play and the temporary three-tab table remain available.

## Release checks and recovery

Use `pnpm build` for the verified club build. See the [release and recovery guide](docs/DEPLOYMENT.md) for production settings, migration, encrypted backups and rollback. Local development uses the separate commands below.

## Rehearse six simultaneous tables

With the prepared PostgreSQL instance running, `pnpm test:load` uses a disposable schema and port 5196. It connects 18 authenticated test identities through 36 Socket.IO connections, completes six nine-deal matches, repeats selected requests and recreates the server between deals. The harness checks each projection, chat isolation, action counts and final results.

Delays of 30 and 150 ms are injected around requests. A retry models a lost acknowledgement at the application layer. The reported timing includes the delay and any retry. Memory is for the clients and server in one Node process. Byte counts measure received application events serialized as JSON. They exclude database, browser assets, transport overhead, voice and acknowledgements.

## Create the club owner and invite a member

With the project toolchain on PATH and the project PostgreSQL instance running, run `pnpm dev:club`. This builds the client, applies migrations and serves [the local club](http://127.0.0.1:5194/). The club only listens on this computer.

1. Before an owner exists, the server writes `.tools/club/owner.html`. Open this file in a browser and click **KINEZI**. The link fills the invitation field. It expires after an hour or on server restart. Restarting the club before setup replaces it. Keep this file private.
2. Choose a unique display name and suit. Select **Create profile**. Save the recovery code privately before continuing. The server never returns the same code again.
3. Select **I saved my code**, then **My profile** and **Create invitation**. Any member can generate one single-use link per friend. Links last 24 hours and can be revoked. Use three separate browser profiles on this computer. Ordinary tabs share a login.
4. To restore access, select **Recover profile**, enter the saved code and store its replacement. Prior sessions stop working. Signing out also requires the recovery code to sign in again.

## Play a private club match

1. Select **Create table**. All club members can see the table and seated players. Before play, the host can select **Remove** beside a guest and confirm **Free seat**. This also works for offline guests.
2. Members click a waiting table with an open seat. Hosts can still share an optional 24-hour table link. All three players select **Ready**. The host selects **Start match**. Each player selects **Open match**.
3. Return to the lobby to reopen a saved game. To simulate an absent player, close all of that player's club tabs. **Back to lobby** keeps the player online.
4. To end an unfinished match when exactly one player is offline, both remaining players select **End without a winner** and **Confirm my vote** in the lobby. A player can withdraw a pending vote. A change in connected players at the table clears the votes.

Run `pnpm test:club` for isolated profile, recovery and multiplayer checks on port 5195 with a temporary database schema.

Profile data lives in the club schema. The saved table below still uses development seats. Do not forward loopback links to other devices or expose either development server publicly.

## Optional table voice

In an open club match, select the microphone icon and **Join voice**. Allow microphone access only if you want to speak. Voice is a direct browser connection and can reveal your network address to the other participants. The panel shows who is connected, speaking or muted. **Mute microphone** stops outgoing sound. **Silence speakers** silences incoming audio independently.

Closing the panel or returning to the lobby keeps the call active for a rematch. Select **Leave voice** to stop the microphone. Opening your profile, switching tables, closing the page or losing the lobby connection also ends your participation. Rejoin manually after a disconnect. There is no relay configured, so some networks may prevent calls. Cards remain playable without voice.

## Chat with friends

Select the speech bubble in the lobby to talk to club members. The bubble inside a game opens a separate chat for that table. Type text or emoji and press Enter or the send button. The badge counts incoming messages while the conversation is closed on the current screen.

The server keeps up to 50 recent messages per conversation in memory. Table chat can carry over to a rematch with the same seats. Restarting the server clears all conversations. Each member can send six messages per ten seconds across all tabs and channels.

## Play again at the same table

After the ninth deal, select **Back to lobby for a rematch**. Each player selects **Accept rematch** on the finished table within 24 hours. The counter shows how many players have agreed. Consent stays saved across reconnects. Use **Withdraw consent** before the third acceptance to cancel your own choice. If the table changes while you respond, review the updated counter and try again.

The third confirmation starts a fresh match automatically with the same seats and a randomly chosen initial dealer. Select **Open match**. The previous result remains in **Recent matches**. Abandoned matches cannot be replayed this way.

## Review a completed match

Open **Recent matches** in the lobby. Select a date and player group to see the scores for all nine deals. **So far** shows cumulative penalties after the first and second rounds. The lowest final total wins. A tie for lowest is a draw. The list includes your last 20 completed club matches and excludes unfinished and abandoned games.

## Check the standings

Open **Leaderboard** in the lobby for all players with completed club matches. **My profile** shows your rank, matches, wins, win percentage, deals won, draws, losses, total penalties and average penalties per match. It also links to recent results. The lowest average ranks first. The ranking uses the full average and displays two decimal places. Equal averages share a place. Only players tied for the lowest match score receive a draw.

## Optional club installation

Open [the club](http://127.0.0.1:5194/) in a regular Chrome profile on the host computer. Use the browser's installation option to open KINEZI in a separate window. The local server and database must keep running. A previously loaded app can show a connection notice offline. Profiles and gameplay require a connection. To switch to a waiting update, close all club windows and tabs in that browser profile and reopen the club.

## Try a saved match

With the prepared local database running, use `pnpm dev:saved` and open [the saved table](http://127.0.0.1:5192/) in three independently opened tabs. Join once per tab. Play a card and refresh the page. To rehearse a server interruption, stop the application with Ctrl+C in its terminal and run `pnpm dev:saved` again. Leave the tabs and database open. The server resumes the unfinished match. The clients reconnect and recover their seats, cards and scores. A finished match stays in the database. Restart after finishing to begin a fresh match.

This loopback trial uses temporary identities in an isolated `trial` schema. Each tab holds a separate credential in session storage. Keep the original tabs open. Losing a credential can strand a seat until expiry, seven days from issuance. Development seats with expired credentials can be claimed again. Only use this on a trusted computer.

### Local PostgreSQL on the prepared Intel Mac

Use the project toolchain described below. The following commands run from the repository root. The project-local PostgreSQL 17.12 data directory is already initialized on the prepared Mac. On another Intel Mac, run this **once** in a fresh checkout.

```sh
npm install --prefix .tools/pg --ignore-scripts --no-audit --no-fund @embedded-postgres/darwin-x64@17.12.0-beta.19
mkdir -p .tools/pg/run
chmod 700 .tools/pg/run
.tools/pg/node_modules/@embedded-postgres/darwin-x64/native/bin/initdb -U kinezi -D .tools/pg/data --auth-local=trust --auth-host=reject --encoding=UTF8 --locale=C
```

Start the database only if stopped. The private socket directory must remain accessible only to the current OS user. TCP is disabled. Leave this terminal open.

```sh
.tools/pg/node_modules/@embedded-postgres/darwin-x64/native/bin/postgres -D .tools/pg/data -h '' -k "$PWD/.tools/pg/run" -c log_statement=none -c log_min_error_statement=panic -c log_error_verbosity=terse
```

In a second terminal, run the checks or start the saved trial. The integration tests create and remove their own random schemas.

```sh
export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
KINEZI_LOCAL_DB=1 pnpm db:migrate
KINEZI_LOCAL_DB=1 pnpm test:db
pnpm test:restart
pnpm dev:saved
```

The restart test uses installed Chrome and port 5193. To stop the prepared database after stopping its clients, run `.tools/pg/node_modules/@embedded-postgres/darwin-x64/native/bin/pg_ctl -D .tools/pg/data stop -m fast`. Keep all runtime data under ignored `.tools/`. For a separate development database, the migration command accepts a PostgreSQL connection URL from `DATABASE_URL` with no query or fragment. Set only one database mode.

## Run the three-player trial

From the project root with the prepared toolchain, run the following in a separate terminal.

```sh
export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
pnpm dev:table
```

1. Open [the multiplayer table](http://127.0.0.1:5190/) in three fresh tabs or separate browser profiles on this computer. Enter the address separately in each tab. Choose **Join table** once per tab. The server assigns Cole, Nikola and Ana in that order. The fourth join is refused.
2. Check that each tab shows a different hand. Start with the player holding 4♥. Refresh the same tab to check recovery. A duplicate tab sharing the session starts read-only and can request **Take control**.
3. After everyone sees the score, one player chooses **Next deal**. Verify all three totals after nine deals. Stop the trial server with Ctrl+C and restart it for a fresh match. The command builds the client at startup. This port uses the temporary in-memory mode.

The trial runs on loopback only. Anyone with local access can claim an unused seat. Keep the three tabs open. Losing a tab's session storage can strand its seat. Restarting the server clears sessions and the match. Use separate trusted browser sessions for the trial. Do not expose this server to a network.

## Practice or share one device

From the project root, start the loopback-only development server.

```sh
export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
pnpm dev
```

1. Open [the table](http://127.0.0.1:5173/). Practice starts immediately. The holder of 4♥ opens and the first dealer is random. A computer opponent may open.
2. For three people on one device, open **Practice**, choose **Pass & play**, enter distinct names and select **Start match**. Hand over the device while the cards are hidden. The next player selects **Show my hand**.
3. Tap any cards to toggle them. Try **Clear**, drag a card to a different row, or use Alt and the left or right arrow on a focused card. **Sort** offers rank and suit order. Choose **Undo reorder** to reverse the last drag, keyboard move or sort while the hand is open. This preserves selected cards and cannot undo a play. Check the feedback and use **Play** or **Pass**.
4. Check **Scores** for the three rounds and totals. Choose **Next deal** when ready. After deal nine, **Play again** starts a new match.

Reloading starts a fresh practice match. Only the arrangement of a reordered hand is stored locally. The controller holds all three hands in this browser, so share the device only with people you trust. The [original demo](docs/original/Kinezi.html) remains available as a historical reference.

## Start on the prepared Intel Mac

Run from the project root in zsh. The subshell keeps PATH changes local to this check. The existing system Node 8 is too old for the workspace.

```sh
cd /Users/radanovici/Projects/Kinezi
(
  export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
  node --version
  pnpm --version
  pnpm install --offline --frozen-lockfile
  pnpm check
)
```

The offline command assumes the populated project store. Use `pnpm install --frozen-lockfile` with network access on first install.

## Fresh setup

Use [Node 24.24.0](https://nodejs.org/dist/v24.24.0/) per `.node-version` and [pnpm 11.29.1](https://pnpm.io/installation) per `package.json`. With compatible tools on PATH, run `pnpm install --frozen-lockfile` then `pnpm check`. No database, browser download, secrets, global installation or shell startup edit is needed for these checks.

For a **fresh Intel Mac workspace only**, this reproduces the isolated setup from the project root. The pinned archive checksum is for darwin-x64 only. The [Node 24 build targets](https://github.com/nodejs/node/blob/v24.x/BUILDING.md) list macOS 13.5 as the x64 minimum. Use the matching official build on other platforms.

```sh
(
  set -eu
  test "$(uname -m)" = x86_64
  test "$(uname -s)" = Darwin
  test ! -e .tools/node
  mkdir -p .tools/node
  curl --proto '=https' -fsSL --retry 2 https://nodejs.org/dist/v24.24.0/node-v24.24.0-darwin-x64.tar.gz -o .tools/node-v24.24.0-darwin-x64.tar.gz
  echo '584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272  .tools/node-v24.24.0-darwin-x64.tar.gz' | LC_ALL=C shasum -a 256 -c -
  tar -xzf .tools/node-v24.24.0-darwin-x64.tar.gz -C .tools/node --strip-components=1
  export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
  export npm_config_cache="$PWD/.tools/npm-cache"
  npm install --prefix .tools --no-audit --no-fund --ignore-scripts --no-save pnpm@11.29.1
  pnpm install --frozen-lockfile
  pnpm check
)
```

## Development checks

For an interactive session on the prepared Mac run `export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"` in the project root. The change lasts only for the current shell. The pnpm store and isolated runtime are ignored in `.tools/`.

| Command | Purpose |
| --- | --- |
| `pnpm dev:table` | Build and serve a three-client development game on port 5190 |
| `pnpm dev` | Serve the development table on loopback |
| `pnpm build:local` | Build only the local game into `apps/web/dist/local` |
| `pnpm test:e2e` | Run Playwright in an isolated browser with separate local and network test servers on ports 5174 and 5191 |
| `pnpm lint` | Check Biome rules and fail on warnings |
| `pnpm format:check` | Check formatting of supported code and configuration |
| `pnpm format` | Format code and configuration, excluding historical documents, Markdown, generated files and the lockfile |
| `pnpm typecheck` | Check the platform-free engine, browser app, browser tests and remaining workspace separately |
| `pnpm test` | Run archive, engine, property, simulation, server randomness and local web tests without the exhaustive suite |
| `pnpm check` | Run lint, formatting check, typecheck and tests in order |
| `pnpm coverage` | Report engine line and branch coverage with 95% minimums and write `coverage/coverage-summary.json` |
| `pnpm exhaustive` | Compare every size 1–5 card subset to an independent reference and verify counts |
| `pnpm sim --matches 10000 --seed 12345` | Run 90,000 deals with per-transition ownership, turn, legality and score checks |

For a short local trial run `pnpm sim --matches 1 --seed 12345`. The CLI reports moves including passes, draws, average penalty by seat and runtime. Each match uses the base seed plus its zero-based index modulo 2³². A failed simulation reports the single-match command to reproduce it. Random legal choices are for testing only.

[Linux CI](.github/workflows/ci.yml) runs `pnpm check`, local and club web builds and a 100-match smoke simulation on pull requests, main pushes and manual runs. Manual dispatch also runs coverage, exhaustive classification, the full 10,000-match simulation and the browser suite. Check [PLAN.md](PLAN.md) for actual local results and remote status.

[Playwright's current host requirements](https://playwright.dev/docs/intro#system-requirements) list macOS 14 or newer. The local suite uses installed Chrome on this Ventura Mac. On Ubuntu, prepare Chromium with `pnpm exec playwright install --with-deps chromium` before running `pnpm test:e2e`. Emulation covers layout and input. Real phone acceptance remains open.

## Project map

- [PLAN.md](PLAN.md) tracks delivery, acceptance checks, owner time and the next task. Read [AGENTS.md](AGENTS.md) before working.
- [PROJECT_SPEC.md](PROJECT_SPEC.md) defines the product. [docs/RULES.md](docs/RULES.md) defines play and mathematical expectations.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the engine, state transitions, persistence and recovery. [docs/PROTOCOL.md](docs/PROTOCOL.md) defines planned REST and Socket.IO messages.
- [docs/DECISIONS.md](docs/DECISIONS.md) records the original review, open choices, compatibility, pricing and risks.
- `packages/engine/src` contains the rules. `packages/engine/tests` contains the independent classification and move reference. `packages/engine/tools` contains the deterministic simulator. `tests/archive.test.ts` protects the read-only originals.
- `packages/protocol` validates development messages. `apps/server/src/dev.ts` starts Fastify and Socket.IO. `apps/server/src/table.ts` owns the match. `apps/web/src/network` is the network client.
- `apps/web/src/table` contains the shared table UI. `apps/web/src/local` holds the development controller. `apps/web/src/i18n/en.ts` holds English copy. `tests/e2e` exercises browser behavior.
- `.env.example` lists server settings. Keep all real credentials outside Git.
