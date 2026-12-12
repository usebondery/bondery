# Claude package

The builder writes `llm-plugins/claude`. Do not edit that folder. Source rules are in [source-config.md](./source-config.md). The branch rule below is the Claude publish contract. Other tag gates stay in [bondery-release](../../bondery-release/SKILL.md). The workflow row is in [ci-triggers.md](../../bondery-release/references/ci-triggers.md).

## Output contract

The generated tree includes:

- `.claude-plugin/plugin.json`
- `.mcp.json`
- rendered skills
- the rendered readme
- the copied `LICENSE`
- `.claude-plugin/icon.png`

The builder writes `version` from the root `package.json`.

`.mcp.json` uses server name `bondery`, `type` `http`, and `https://api.usebondery.com/mcp`.

Set `icon` as `./.claude-plugin/icon.png`.

Write `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, and `termsOfServiceUrl` from `links` in the source config. Anthropic's directory reads them for the listing. Claude Code ignores them at load time, so a "Claude Code ignores it" notice from the submission check needs no action.

The [manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference) is the source of truth for which manifest fields exist. Check it before you add or remove a field.

Do not add a component key.

## `claude-plugin` branch

When `llm-plugins/claude` changes, a production tag `vX.Y.Z` may fast-forward `claude-plugin`.

An RC tag never fast-forwards `claude-plugin`.

When the only change under `llm-plugins/claude` is the version field, the publish is a green skip. The check passes. The workflow does not push `claude-plugin`.

A human runs Portal Submit. A human runs Portal Publish.

## Connect text

Claude connect text may name Claude. Claude connect text may include `Use Claude's published identity`.

Put that text inside the connect block. The OpenAI replacement of the block must not contain the word Claude. Text rules are in [guidelines.md](./guidelines.md).

## Checklist

- [ ] Output has `.claude-plugin/plugin.json` and `.mcp.json`
- [ ] `.mcp.json` uses `type` `http`
- [ ] `icon` is `./.claude-plugin/icon.png`
- [ ] The manifest has `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, and `termsOfServiceUrl` from `links`
- [ ] The manifest has no component key
- [ ] `version` matches the root `package.json`
- [ ] A production tag fast-forward is limited to a real `llm-plugins/claude` change
- [ ] An RC tag does not move `claude-plugin`
- [ ] A version-only bump stays a green skip
- [ ] Portal Submit and Portal Publish stay human
- [ ] Claude naming stays inside the connect block
