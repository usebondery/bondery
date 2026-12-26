# OpenAI portal submit

This file is a human checklist. This change does not implement the portal. OpenAI offers no submission API, so a human uploads the ZIP in the portal. Portal Submit and Portal Publish stay human steps.

Package limits are in [openai-package.md](./openai-package.md).

## Get the ZIP

CI builds the ZIP at each production tag. Do not build it locally for a submission.

1. Open the GitHub release of the production tag `vX.Y.Z`.
2. Download `bondery-openai-plugin-X.Y.Z.zip`.
3. Open the `release_openai_plugin` job summary in the `Release - Bondery` run. It shows the size, the SHA-256, the release notes, and whether plugin content changed since the previous release. That comparison is against the previous release, not against your last portal submission.
4. Submit the ZIP only when plugin content changed or the portal needs it.

Never commit the ZIP. A release candidate tag builds a rehearsal ZIP as an Actions artifact only. Do not submit it.

If the job failed, run `Shared - Release OpenAI plugin` by hand with the production tag and `publish` set to true.

## Rules that shape each ZIP

- A new release needs a new manifest version. The portal rejects a repeat with `plugin_version_unchanged`. The root `package.json` supplies the version.
- `publication.release_notes` is required for the final remote MCP submission. When a later ZIP omits it, the portal keeps the old text. Every release ZIP therefore carries fresh notes. The builder adds them at pack time from the changelog page. Only entries whose area starts with `MCP` or `Plugins` count. The limit is 4000 characters.
- `review.demo_recording_url` is optional in the ZIP. The builder omits it when the config value is empty. When a later ZIP omits it, the portal keeps the value you saved.

## Before submit

Use a verified individual identity or a verified business identity.

The OpenAI project must use global data residency. When the project uses EU data residency, the portal cannot accept an MCP plugin.

The portal issues the domain-challenge token after the first ZIP upload. The website serves that token as plain text at `https://usebondery.com/.well-known/openai-apps-challenge`, from `apps/website/src/app/.well-known/openai-apps-challenge/route.ts`. Set **Challenge Base URL** in the portal to `https://usebondery.com`, because the default is the API host. When the portal issues a new token, change the constant in that route and deploy the website. The API and the extension do not need a release.

Prepare five positive cases and three negative cases. Store those cases in `plugin.config.json`.

Add a demo video URL before submit. Enter it in the portal when the ZIP omits it. To record it, read [openai-demo-video.md](./openai-demo-video.md).

Give the reviewer an account with sample data. Import `packages/tests/sample-data/bondery/bondery-sample-export.zip` in **Settings → Import**. The test prompts name only contacts from that file, and `scripts/pkg/build-llm-plugins.test.mjs` fails on any other name.

The history behind those contacts is in `packages/tests/sample-data/bondery/demo-story.mjs`. Edit it there, run `node packages/tests/sample-data/bondery/build-sample-zip.mjs`, then `pnpm run sample-data:base`. Its upcoming events run through 2027.

The account must meet these rules:

- No MFA.
- No email code and no SMS code.
- No magic link.
- No access that needs a private network.
- Not expired.

Every tool needs explicit `readOnlyHint`, `openWorldHint`, and `destructiveHint` values. Enter a short justification for each value in the portal. Hint values are in [guidelines.md](./guidelines.md).

## Commerce ban

Do not mention the $10 plan in the listing or in a skill. Do not mention the trial in the listing or in a skill. Do not put a checkout link in the listing or in a skill.

A reviewer may authenticate with an existing paid account.

Policy wording stays in [bondery-legal](../../bondery-legal/SKILL.md).

## After publish

OpenAI scans tool changes from the live server. A skill change needs a new ZIP. A metadata change needs a new ZIP.

Do not change the MCP URL in the update flow.

A human runs Portal Submit. A human runs Portal Publish.

## Checklist

- [ ] The identity is a verified individual or a verified business
- [ ] The OpenAI project uses global data residency
- [ ] The ZIP comes from the GitHub release of the production tag, not from a local build
- [ ] The manifest version is new, and the ZIP carries fresh release notes
- [ ] The challenge token is requested after the first ZIP upload, then served as plain text by the website, and Challenge Base URL is `https://usebondery.com`
- [ ] Five positive cases and three negative cases are in the config
- [ ] A demo video URL is ready before submit, and an empty `demo_recording_url` stays omitted
- [ ] The reviewer account has sample data, no MFA, no email or SMS code, no magic link, no private-network need, and no expiry
- [ ] Every tool has explicit `readOnlyHint`, `openWorldHint`, and `destructiveHint` values, with a justification in the portal
- [ ] The listing and skills omit the $10 plan, the trial, and any checkout link
- [ ] Tool updates rely on the live server scan
- [ ] A skill or metadata change ships as a new ZIP
- [ ] The MCP URL stays unchanged in the update flow
- [ ] The ZIP is not committed
