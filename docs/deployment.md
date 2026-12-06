# Deployment runbook

## Verify changes

1. Install dependencies with `bun install --frozen-lockfile`.
2. Run `bun run verify` to check formatting, run the tests, and build the site.
3. Use `bun run dev` to inspect the change locally.
4. Include the local results in the pull request.

Pull requests rely on local verification. GitHub requires squash merges to `main` and blocks force-pushes and deletion. Workflows proposed by external contributors require approval. Cloudflare Pages automatic previews are off.

## Deploy production

GitHub Actions runs verification on pushes to `main`. When Release Please creates a release, it calls **Page Deploy**. That workflow runs verification again and publishes `dist` to the `main` branch of the `portfolio` Pages project. GitHub allows only `main` to use the `production` environment.

To deploy `main` manually, run `gh workflow run prod-page-deploy.yml --ref main` from the repository. Check that the **Publish** step succeeds and that the Cloudflare Pages production deployment points to the workflow commit.

The optional `wrangler.toml` configures a Cloudflare Worker. Run `bunx wrangler deploy --dry-run` to validate that configuration locally. `bun run build` clears the generated `.wrangler/deploy/config.json` file so Wrangler uses the checked-in Worker configuration.

## Rotate the Pages credential

1. Create a Cloudflare API token with Pages Edit access for the account that owns `portfolio`.
2. Save it as `CLOUDFLARE_API_TOKEN` in GitHub’s `production` environment.
3. Run **Page Deploy** from `main` and check that **Publish** succeeds.
4. If a repository-level copy exists, remove it after the successful deployment.
5. If the old token has no other consumers, revoke it in Cloudflare.

GitHub gives the environment secret precedence over a repository secret with the same name. Keep the named secret in the Release Please caller and in the reusable workflow declaration.

## Keep game records

Reindeer Roundup can send a record of each level a player finishes: where the level started, every input, and the claimed result. The site stores the records in a Cloudflare D1 database at `POST /api/santa/runs` without checking them, because a replay takes longer than the free plan lets a request run. You check them later on your own machine with a script. This is groundwork for a leaderboard. Nothing is shown to players yet.

The feature is off until two things are set: the `SANTA_RUNS` database binding and the `VITE_PUBLIC_ROUNDUP_RUNS` build flag. Without the binding, the API answers 503 and does nothing. Without the flag, the game sends nothing.

Records hold no IP address, no cookie and no name. The only identifier is a random id that the browser makes once and keeps in `localStorage`. The API accepts 200 records a day from one device and 2000 a day in total. A record is about 1 to 3 KB, and the API refuses one larger than 32 KB.

Before you show any scores in public, add Cloudflare Turnstile to the API. Without it, anyone can fill the daily quota.

### Turn it on

1. Create the database: `bunx wrangler d1 create santa-runs`.
2. Create the tables: `bunx wrangler d1 execute santa-runs --remote --file=migrations/0001_santa_runs.sql`.
3. In the Cloudflare dashboard, open **Workers & Pages**, select the `portfolio` Pages project, and go to **Settings** > **Bindings** > **Add** > **D1 database bindings**. Set **Variable name** to `SANTA_RUNS` and select `santa-runs`.
4. In GitHub, add the variable `VITE_PUBLIC_ROUNDUP_RUNS` with the value `1` to the `production` environment. **Page Deploy** passes it to the build. The tests ignore it, so no test sends a record.
5. Deploy: run `gh workflow run prod-page-deploy.yml --ref main`, or wait for the next release. A new binding works only after the next deployment.
6. Play a level to the end. Then run `bunx wrangler d1 execute santa-runs --remote --command "SELECT id, level, score, status FROM santa_runs"` and check that the level is there.

The checked-in `wrangler.toml` configures a Worker, not the Pages project, so `wrangler pages deploy` ignores it and uses the dashboard bindings. Do not add `pages_build_output_dir` to it. That would make the file the source of truth for the Pages project's settings.

To turn it off, delete the GitHub variable and deploy again. To also stop the API, remove the binding and deploy again.

### Verify records

A record replays only with the rules of the site version that recorded it. The script uses the rules at your checkout.

1. Export the unverified records, together with the earlier records from the same device and seed:

   ```sh
   bunx wrangler d1 execute santa-runs --remote --json --command "SELECT * FROM santa_runs WHERE (device, seed) IN (SELECT device, seed FROM santa_runs WHERE status = 'unverified') ORDER BY id" > santa-runs.json
   ```

2. Check out the tag of the current release, for example `git checkout v0.17.0`.
3. Run `bun scripts/verify-santa-runs.ts santa-runs.json santa-run-verdicts.sql`. The script uses no network and no credentials. It prints a short report and writes the SQL file.
4. Read the report. Then apply the verdicts: `bunx wrangler d1 execute santa-runs --remote --file=santa-run-verdicts.sql`.
5. If the report lists records from another version, check out that version's tag and repeat steps 3 and 4 with the same export. Records that wait on an earlier record are checked on a later run, after the earlier one is verified.
6. Delete `santa-runs.json` and `santa-run-verdicts.sql`. Do not commit them.

The SQL file also deletes the daily counts from before yesterday.

## Update an Action

Pin each external Action to a full commit SHA from its upstream repository. Keep the release tag in a comment next to the SHA. GitHub enforces the pin requirement for this repository.
