# Working on KINEZI

Speak to the owner in Serbian, Latin script. Use English in code, identifiers, comments, technical documents and commit messages. Keep English interface copy in one localization catalog and prepare for Serbian.

## Start each session

1. Read this file, [PLAN.md](PLAN.md), then inspect `git status --short --branch`. On a fresh repository there may be no commits.
2. Read [PROJECT_SPEC.md](PROJECT_SPEC.md), [docs/RULES.md](docs/RULES.md) and the relevant architecture, protocol and decisions. Follow the current approved phase. Check the local runtime and relevant baseline using [README.md](README.md).
3. Describe the intended change, modules, risks and acceptance criteria. If a phase awaits owner review, respect that boundary. Work on one coherent feature at a time.

## Engineering constraints

- Current owner instructions and the updated handoff take precedence. Preserve the confirmed game in `docs/RULES.md`. Ask about genuine rule ambiguities and record unresolved choices in `docs/DECISIONS.md`. Continue independent work.
- Keep `docs/original/` byte-for-byte intact. Its HTML guides interactions. Its earlier roadmaps, tooling instructions and automation policies are historical only. Never regenerate checksum expectations to hide an edit.
- Use strict TypeScript, explicit boundaries, small pure functions, immutable transitions, typed errors and no unexplained `any`. Pin direct tooling and update the pnpm lockfile with dependency changes.
- One deterministic `packages/engine` for preview and server validation. Inject randomness. Keep clocks, Node crypto, databases, UI and network out of engine code. Guard the engine's platform independence in its own typecheck when sources land.
- Server owns outcomes. Derive actor from the session. Validate inputs and membership, serialize per table, deduplicate, commit before publishing. Send individual allowlisted views. Never expose hidden hands in messages, errors, telemetry or logs. Keep local arrangement, chat, presence and voice separate from match version.
- Design for three players per table and six full tables. No paid resources, runtime AI, extra services or speculative infrastructure. Verify provider terms before depending on them.
- Keep work inside the project. No unrelated directories, personal browser profiles, credentials, destructive cleanup, system changes or global installs. Never reveal secrets. No external uploads, remotes, pushes, infrastructure creation or deployment without explicit permission. Suggest commits at phase review. Only commit when authorized.

## Finish and verify

Write tests with each feature, run focused tests after changes and `pnpm check` at phase boundaries. Follow the phase gates in PLAN.md for exhaustive rules, simulation, privacy, recovery, device and load tests. Report actual commands, results, runtimes and gaps. Never count documentation, arithmetic, emulation or planned CI as an executed gameplay or device test.

Update PLAN.md after each meaningful task with progress, evidence, blockers and next action. Keep affected contracts and decisions current. Avoid redundant logs. At phase end summarize changes, outstanding issues, manual verification and a suggested commit message in Serbian. Wait for owner review before the next major phase.
