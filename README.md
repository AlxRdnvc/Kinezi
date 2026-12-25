# KINEZI

A private three-player card game for friends. **Phase 0 is complete.** The repository contains the current specification, a development workspace and archive integrity tests. The playable reference is [docs/original/Kinezi.html](docs/original/Kinezi.html). Open that file directly in a browser to try the original practice game with two bots. It intentionally puts 4♥ in the human hand. No production game, app server, simulator or database is included yet.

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
| `pnpm lint` | Check Biome rules and fail on warnings |
| `pnpm format:check` | Check formatting of supported code and configuration |
| `pnpm format` | Format code and configuration, excluding historical documents, Markdown, generated files and the lockfile |
| `pnpm typecheck` | Strict TypeScript, no emitted files |
| `pnpm test` | Run Vitest once. Currently checks five original file digests against the pre-setup baseline |
| `pnpm check` | Run lint, formatting check, typecheck and tests in order |

A private Linux workflow in [.github/workflows/ci.yml](.github/workflows/ci.yml) is configured for pull requests, main pushes and manual checks once a remote is authorized. Local success does not establish a remote CI result.

[Playwright's current host requirements](https://playwright.dev/docs/intro#system-requirements) list macOS 14 or newer. Local Chrome worked for a limited offline investigation on Ventura using an isolated browser context. Plan regular browser tests on supported Ubuntu and acceptance on real phones. The temporary browser inspection tools are outside the workspace dependency graph.

## Project map

- [PLAN.md](PLAN.md) tracks delivery, acceptance checks, owner time and the next task. Read [AGENTS.md](AGENTS.md) before working.
- [PROJECT_SPEC.md](PROJECT_SPEC.md) defines the product. [docs/RULES.md](docs/RULES.md) defines play and mathematical expectations.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the engine, state transitions, persistence and recovery. [docs/PROTOCOL.md](docs/PROTOCOL.md) defines planned REST and Socket.IO messages.
- [docs/DECISIONS.md](docs/DECISIONS.md) records the original review, open choices, compatibility, pricing and risks.
- `packages/engine/package.json` reserves the pure engine workspace. Future server, web and protocol packages enter when needed. `tests/archive.test.ts` protects the read-only originals.
- `.env.example` lists future server settings only. Keep all real credentials outside Git.
