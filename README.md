# KINEZI

A private three-player card game for friends. **Phase 3 supports a private development match in three browser sessions on one computer.** Practice and Pass & play remain available. Accounts, durable matches and external access are future work.

## Run the three-player trial

From the project root with the prepared toolchain, run the following in a separate terminal.

```sh
export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
pnpm dev:table
```

1. Open [the multiplayer table](http://127.0.0.1:5190/) in three fresh tabs or separate browser profiles on this computer. Enter the address separately in each tab. Choose **Join table** once per tab. The server assigns Cole, Nikola and Ana in that order. The fourth join is refused.
2. Check that each tab shows a different hand. Start with the player holding 4♥. Refresh the same tab to check recovery. A duplicate tab sharing the session starts read-only and can request **Take control**.
3. After everyone sees the score, one player chooses **Next deal**. Verify all three totals after nine deals. Stop the trial server with Ctrl+C and restart it for a fresh match. The command builds the client at startup.

The trial runs on loopback only. Anyone with local access can claim an unused seat. Keep the three tabs open. Losing a tab's session storage can strand its seat. Restarting the server clears sessions and the match. Use separate trusted browser sessions for the trial. Do not expose this server to a network.

## Practice or share one device

From the project root, start the loopback-only development server.

```sh
export PATH="$PWD/.tools/node/bin:$PWD/.tools/node_modules/.bin:$PATH"
pnpm dev
```

1. Open [the table](http://127.0.0.1:5173/). Practice starts immediately. The holder of 4♥ opens and the first dealer is random. A computer opponent may open.
2. For three people on one device, open **Practice**, choose **Pass & play**, enter distinct names and select **Start match**. Hand over the device while the cards are hidden. The next player selects **Show my hand**.
3. Tap any cards to toggle them. Try **Clear**, drag a card to a different row, or use Alt and the left or right arrow on a focused card. **Sort** offers rank and suit order. Check the feedback and use **Play** or **Pass**.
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

[Linux CI](.github/workflows/ci.yml) runs `pnpm check`, the local web build and a 100-match smoke simulation on pull requests, main pushes and manual runs. Manual dispatch also runs coverage, exhaustive classification, the full 10,000-match simulation and the browser suite. Check [PLAN.md](PLAN.md) for actual local results and remote status.

[Playwright's current host requirements](https://playwright.dev/docs/intro#system-requirements) list macOS 14 or newer. The local suite uses installed Chrome on this Ventura Mac. On Ubuntu, prepare Chromium with `pnpm exec playwright install --with-deps chromium` before running `pnpm test:e2e`. Emulation covers layout and input. Real phone acceptance remains open.

## Project map

- [PLAN.md](PLAN.md) tracks delivery, acceptance checks, owner time and the next task. Read [AGENTS.md](AGENTS.md) before working.
- [PROJECT_SPEC.md](PROJECT_SPEC.md) defines the product. [docs/RULES.md](docs/RULES.md) defines play and mathematical expectations.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the engine, state transitions, persistence and recovery. [docs/PROTOCOL.md](docs/PROTOCOL.md) defines planned REST and Socket.IO messages.
- [docs/DECISIONS.md](docs/DECISIONS.md) records the original review, open choices, compatibility, pricing and risks.
- `packages/engine/src` contains the rules. `packages/engine/tests` contains the independent classification and move reference. `packages/engine/tools` contains the deterministic simulator. `tests/archive.test.ts` protects the read-only originals.
- `packages/protocol` validates development messages. `apps/server/src/dev.ts` starts Fastify and Socket.IO. `apps/server/src/table.ts` owns the match. `apps/web/src/network` is the network client.
- `apps/web/src/table` contains the shared table UI. `apps/web/src/local` holds the development controller. `apps/web/src/i18n/en.ts` holds English copy. `tests/e2e` exercises browser behavior.
- `.env.example` lists future server settings only. Keep all real credentials outside Git.
