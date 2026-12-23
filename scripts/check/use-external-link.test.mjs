/**
 * Regression tests for biome/plugins/use-external-link.grit.
 *
 * Biome runs plugins only on files on disk (not on stdin), so each case is
 * written into a throwaway project in the OS temp directory with its own
 * biome.json that loads the plugin and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const EXTERNAL_LINK_RE = /ExternalLink.*newTabLabel.*AnchorLink, ButtonLink or ActionIconLink/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "use-external-link.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Wraps one JSX element in a component so the file is valid TSX. */
function component(element) {
  return `export function Fixture() {
  return (
    ${element}
  );
}`;
}

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  [
    "apps/webapp/src/hand-rolled-anchor.tsx",
    component(`<Anchor href="https://example.com" target="_blank">Example</Anchor>`),
    1,
  ],
  [
    "apps/webapp/src/hand-rolled-self-closing.tsx",
    component(`<Anchor href="https://example.com" target="_blank" />`),
    1,
  ],
  [
    "apps/webapp/src/hand-rolled-html-anchor.tsx",
    component(`<a href="https://example.com" target="_blank">Example</a>`),
    1,
  ],
  [
    "apps/webapp/src/hand-rolled-braced-string.tsx",
    component(`<a href="https://example.com" target={"_blank"}>Example</a>`),
    1,
  ],
  [
    "apps/webapp/src/hand-rolled-single-quote.tsx",
    component(`<a href="https://example.com" target='_blank'>Example</a>`),
    1,
  ],
  [
    "apps/webapp/src/hand-rolled-unstyled-button.tsx",
    component(
      `<UnstyledButton component="a" href="https://example.com" target="_blank">Example</UnstyledButton>`,
    ),
    1,
  ],
  [
    "apps/webapp/src/hand-rolled-member-name.tsx",
    component(`<Ui.Link href="https://example.com" target="_blank">Example</Ui.Link>`),
    1,
  ],
  [
    "apps/webapp/src/similar-component-name.tsx",
    component(
      `<ExternalLinkCard href="https://example.com" target="_blank">Example</ExternalLinkCard>`,
    ),
    1,
  ],
  [
    "apps/webapp/src/external-link.tsx",
    component(
      `<ExternalLink href="https://example.com" newTabLabel="opens in new tab">Example</ExternalLink>`,
    ),
    0,
  ],
  [
    "apps/webapp/src/anchor-link.tsx",
    component(`<AnchorLink href="/docs" target="_blank">Docs</AnchorLink>`),
    0,
  ],
  [
    "apps/webapp/src/button-link.tsx",
    component(`<ButtonLink href="/docs" target="_blank">Docs</ButtonLink>`),
    0,
  ],
  [
    "apps/webapp/src/action-icon-link.tsx",
    component(`<ActionIconLink href="/docs" target="_blank" label="Docs" />`),
    0,
  ],
  [
    "apps/webapp/src/brand-tile-link.tsx",
    component(`<BrandTileLink href="/docs" target="_blank">Docs</BrandTileLink>`),
    0,
  ],
  ["apps/webapp/src/same-tab.tsx", component(`<a href="/docs" target="_self">Docs</a>`), 0],
  [
    "apps/webapp/src/computed-target.tsx",
    component(`<a href="/docs" target={isExternal ? "_blank" : undefined}>Docs</a>`),
    0,
  ],
  [
    "packages/mantine-next/src/ExternalLink/ExternalLink.tsx",
    component(`<Anchor href="https://example.com" target="_blank">Example</Anchor>`),
    0,
  ],
  [
    "packages/mantine-next/src/PressableCard/PressableCard.tsx",
    component(`<a href="https://example.com" target="_blank">Example</a>`),
    0,
  ],
  [
    "packages/mantine-next/src/StoreBadgeButton/StoreBadgeLink.tsx",
    component(`<a href="https://example.com" target="_blank">Example</a>`),
    0,
  ],
  [
    "packages/mantine-next/src/Other/Other.tsx",
    component(`<a href="https://example.com" target="_blank">Example</a>`),
    1,
  ],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-external-link-"));
  copyFileSync(pluginPath, join(projectDir, "rule.grit"));
  writeFileSync(
    join(projectDir, "biome.json"),
    JSON.stringify({
      formatter: { enabled: false },
      linter: { enabled: true },
      plugins: ["./rule.grit"],
      root: true,
    }),
  );
  for (const [path, source] of CASES) {
    mkdirSync(dirname(join(projectDir, path)), { recursive: true });
    writeFileSync(join(projectDir, path), `${source}\n`);
  }

  const result = spawnSync(
    process.execPath,
    [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
    { cwd: projectDir, encoding: "utf8" },
  );
  const report = JSON.parse(result.stdout);
  for (const diagnostic of report.diagnostics) {
    if (diagnostic.category !== "plugin") {
      continue;
    }
    assert.match(diagnostic.message, EXTERNAL_LINK_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("use-external-link Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
