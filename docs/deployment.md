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

## Update an Action

Pin each external Action to a full commit SHA from its upstream repository. Keep the release tag in a comment next to the SHA. GitHub enforces the pin requirement for this repository.
