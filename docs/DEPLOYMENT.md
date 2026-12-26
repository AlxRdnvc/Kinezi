# KINEZI release and recovery

The owner authorized a free online test. Keep one application process and one PostgreSQL database. Table queues, calls and chat are process-local. A second live writer would split those services.

## Free hosting trial

Use the root render.yaml Blueprint with a fresh direct Neon PostgreSQL connection in Frankfurt. Keep pooling off. Supply DATABASE_URL through the dashboard as a URL ending at the database name, without query parameters. The server independently enables TLS. Supply KINEZI_OWNER_TOKEN as described below. Render supplies PORT and RENDER_EXTERNAL_URL. APP_ORIGIN takes precedence for a custom domain. Migrations run at startup. Use only backward-compatible migrations and avoid deployments during games. Verify free plans before creating resources. Automatic deploys are disabled. Remove the owner token after registration.

For a short test on the prepared Mac, start local PostgreSQL and run pnpm preview:online with the official cloudflared executable at .tools/tunnel/cloudflared. This exposes the club through a public random URL until Ctrl+C. Open .tools/online/owner.html privately. The online_test schema persists across restarts but the URL changes. Save recovery codes before stopping. Never commit this file or share the owner link.

## Public acceptance check

Run `APP_ORIGIN=https://your-service.onrender.com pnpm test:host` with the actual bare HTTPS origin. Never pass an invitation or recovery code. This uses a fresh browser context, allows 90 seconds for a cold start and checks health, anonymous HTTP and WebSocket denial, the manifest, service worker, two viewport widths and offline display. It does not register a player. Verify actual invitations separately with the owner. Use one invitation per new member, then share the same private table link with both members. The Share buttons use the device share sheet when available. Copy remains available otherwise.

## Build and review

From the repository root use Node 24 and the pnpm version in package.json.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

The build emits the club under `apps/web/dist/club`. Its check accepts the expected web assets and rejects extra files, source maps, missing worker references and known development markers. It is a targeted check. Inspect changes to dependencies, public files and embedded configuration before release. Serve the application through the Node entry point. Keep the repository, server source, local game, three-tab trial and private bootstrap files outside the static directory.

On the prepared Intel Mac, use the private project database with `KINEZI_LOCAL_DB=1 pnpm test:db` and `pnpm test:release`. These commands create disposable schemas. `pnpm test:cold` starts a separate bundled PostgreSQL instance on a private socket, restarts it, restores an archive into a fresh schema and removes its temporary directory. The injected HTTPS-origin test does not exercise a real TLS endpoint.

## Candidate hosting and budget

Reviewed 2026-12-26. Frankfurt is available in both [Render regions](https://render.com/docs/regions) and [Neon regions](https://neon.com/docs/introduction/regions). It is a candidate for measuring Serbia and US latency. No region or provider is provisioned.

- [Render Free](https://render.com/docs/free) provides 750 free instance hours per workspace per month and can sleep after 15 idle minutes. A continuously running instance in a 31-day month would use 744 hours. Check other services, bandwidth and build minutes before enabling any trial. Use a dedicated free workspace without a payment method. Accept suspension instead of automatic billing.
- [Neon Free](https://neon.com/pricing) lists 100 CU-hours and 5 GB of network transfer per project per month. At 0.25 CU, 100 CU-hours cover 400 active hours. Check storage, actual usage and suspension behavior in the account before a trial. Do not run synthetic keep-alives. The health route performs no database query.

Recheck live limits and obtain approval before creating resources. No TURN service is configured. Cross-network audio needs separate testing.

## Configuration and migration

Use the host's private runtime settings. Do not expose secrets to Vite, logs, Git or build artifacts. Use separate credentials for the archive key and owner setup. Generate each independently from 32 random bytes encoded as unpadded base64url. Store them in an owner-controlled secret manager.

| Setting | Purpose |
| --- | --- |
| APP_ORIGIN | Exact external HTTPS origin without a trailing slash, path, credentials or query |
| PORT | Listener port assigned by the host |
| DATABASE_URL | PostgreSQL connection URL with encoded username, password, host and database. No query string or fragment. Production enables database TLS. |
| KINEZI_OWNER_TOKEN | First startup only, when the database has no owner |
| KINEZI_BACKUP_KEY | Archive commands only. Keep it separate from the archive and the running service. |

1. Record the current release commit and schema version. Pause writers before a migration and take a verified backup with the old release.
2. Point the migration environment at the intended database. Clear local and trial flags. Run `NODE_ENV=production pnpm db:migrate` once. On failure, keep the service stopped and investigate the migration state.
3. After explicit approval, run `pnpm start` behind HTTPS termination with WebSocket upgrades and the external Host and Origin intact. The application listens on all interfaces on the supplied port. Keep the raw port private. Verify proxy client addresses and rate limiting before opening access.
4. Verify `GET /healthz` and the club page at the public origin. Confirm a foreign Host is refused, a signed-out history request returns 401 and trial routes return 404. Verify secure cookies and WebSocket reconnect in a browser.
5. For an empty club, enter the private owner token in the invitation field within one hour of startup. Save the recovery code privately. Remove the token from runtime secrets after setup. Restarting with the same token before setup starts another one-hour window.
6. Test a private invitation, recovery, a full match and restart before inviting the group. Keep the previous release and database available for rollback.

## Backup and restore

Before migration and after active play sessions, set the source database environment and provide KINEZI_BACKUP_KEY through the secret manager. Use an existing private directory and a new filename each time.

```sh
NODE_ENV=production pnpm db:backup /private/archive/club-YYYYMMDD-HHMM.kzb
```

This is an application data backup for a small club. A read-only repeatable-read transaction captures players, table seats, tables, matches, accepted actions and deal results. It excludes sessions, invitations, chat and audio. The archive contains private hands and recovery digests. AES-256-GCM protects the contents. The writer creates a new file only, with owner-only permissions. It buffers the export in memory and rejects plaintext over 64 MiB. Monitor size and move to managed database backups before approaching the limit. Keep copies outside the hosting service with a separate key and record the matching commit. No schedule is installed.

1. Keep the source database untouched. Create an isolated empty target, explicitly switch DATABASE_URL and verify the target identity. Use the backup's release to run migrations. Keep writers stopped.
2. Run `NODE_ENV=production pnpm db:restore /private/archive/club-YYYYMMDD-HHMM.kzb`. Restore checks the archive authentication tag, table order, column names and types, and requires all club tables empty. Insertions commit together. On error, keep the target offline.
3. Compare saved counts, seat order, totals, standings and latest action versions. Reopen the target and verify a test match resumes with the same hand. Replaying an accepted action ID should return its receipt without changing the version. Run any test moves on a disposable copy.
4. Reissue invitations and require members to recover their profiles. Recovery digests reflect backup time. A code rotated after that point can become valid again while the newer one stops working. Review post-backup changes and disable affected accounts until their owners can be verified. Never restore a compromised archive into service.
5. Only switch traffic after review. Data committed after the selected backup will be absent. Keep the old database isolated to reconcile later writes.

## Rollback and service suspension

Stop the new writer. If the schema is compatible, restart the previous verified release on the current database. Otherwise restore the pre-migration backup to a new target with its matching release. Keep failed databases intact. Verify health, authentication, history and an unfinished match before resuming play. Close all installed club windows and tabs to allow a waiting PWA update to activate.

After a service suspension, check the provider quota and database availability first. Resume the same release and database and verify the last committed action before considering a restore. Calls and chat are transient. Only the local cold-start rehearsal has been executed. Provider suspension, real TLS and failover remain external acceptance checks.
