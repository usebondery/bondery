import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveDocsIcon } from "./docs-icon.js";
import {
  DOCS_ICONS,
  getSimpleIcon,
  isDocsIconName,
  isSimpleIconName,
  SIMPLE_ICONS,
} from "./docs-icons.js";

const DOCS_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "docs");
const FRONTMATTER_RE = /^---\r?\n(?<block>[\s\S]*?)\r?\n---/u;
const FRONTMATTER_ICON_RE = /^icon:\s*["']?(?<icon>[^\s"']+)["']?\s*$/mu;
const UNKNOWN_NAMED_ICON_RE = /Unknown docs icon "Nope".*docs-icons\.ts/u;
const UNKNOWN_SIMPLE_ICON_RE = /Unknown docs icon "si:Nope".*docs-icons\.ts/u;
const UNKNOWN_BARE_SIMPLE_ICON_RE = /Unknown docs icon "Protonmail"/u;

type IconUse = { file: string; icon: string };

/** Every `icon` named by an MDX frontmatter block or a `meta.json` file under `docs/`. */
function collectDocsIcons(dir: string): IconUse[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return collectDocsIcons(path);
    }

    const file = relative(DOCS_ROOT, path).split(sep).join("/");
    let icon: string | undefined;
    if (entry.name.endsWith(".mdx")) {
      const { block } = readFileSync(path, "utf8").match(FRONTMATTER_RE)?.groups ?? {};
      ({ icon } = block?.match(FRONTMATTER_ICON_RE)?.groups ?? {});
    } else if (entry.name === "meta.json") {
      ({ icon } = JSON.parse(readFileSync(path, "utf8")) as { icon?: string });
    }

    return icon ? [{ file, icon }] : [];
  });
}

describe("resolveDocsIcon", () => {
  it("resolves a Tabler name to an element", () => {
    assert.ok(resolveDocsIcon("Server"));
  });

  it("resolves a Simple Icons name to an element", () => {
    assert.ok(resolveDocsIcon("si:Protonmail"));
  });

  it("throws for an unknown name and names the icon and the file to edit", () => {
    assert.throws(() => resolveDocsIcon("Nope"), UNKNOWN_NAMED_ICON_RE);
  });

  it("throws for an unknown Simple Icons name and names the icon", () => {
    assert.throws(() => resolveDocsIcon("si:Nope"), UNKNOWN_SIMPLE_ICON_RE);
  });

  it("throws for a bare Simple Icons name, which needs the si: prefix", () => {
    assert.throws(() => resolveDocsIcon("Protonmail"), UNKNOWN_BARE_SIMPLE_ICON_RE);
  });

  it("returns undefined when there is no icon", () => {
    assert.equal(resolveDocsIcon(undefined), undefined);
  });
});

describe("isDocsIconName", () => {
  it("accepts map keys and rejects other names, including inherited object keys", () => {
    assert.equal(isDocsIconName("Mail"), true);
    assert.equal(isDocsIconName("Nope"), false);
    assert.equal(isDocsIconName("toString"), false);
    assert.equal(isDocsIconName("IconMail"), false);
  });

  it("accepts a prefixed Simple Icons name and rejects the bare name", () => {
    assert.equal(isDocsIconName("si:Protonmail"), true);
    assert.equal(isDocsIconName("Protonmail"), false);
    assert.equal(isDocsIconName("si:Nope"), false);
    assert.equal(isDocsIconName("si:"), false);
    assert.equal(isDocsIconName("si:toString"), false);
    assert.equal(isDocsIconName("SI:Protonmail"), false);
  });

  it("holds an icon component for every key", () => {
    for (const [name, icon] of Object.entries(DOCS_ICONS)) {
      assert.ok(icon, `DOCS_ICONS.${name} is empty`);
    }
  });
});

describe("simple icons map", () => {
  it("holds a path and a colour for every entry", () => {
    for (const [name, icon] of Object.entries(SIMPLE_ICONS)) {
      assert.ok(icon.path.length > 0, `SIMPLE_ICONS.${name} has no path`);
      assert.ok(icon.hex.length > 0, `SIMPLE_ICONS.${name} has no hex colour`);
    }
  });

  it("uses keys that are not Tabler names, so a bare name is never valid", () => {
    for (const name of Object.keys(SIMPLE_ICONS)) {
      assert.equal(Object.hasOwn(DOCS_ICONS, name), false, `${name} is also a Tabler key`);
    }
  });

  it("returns the logo for a prefixed name", () => {
    assert.ok(isSimpleIconName("si:Thunderbird"));
    assert.equal(getSimpleIcon("si:Thunderbird"), SIMPLE_ICONS.Thunderbird);
  });
});

describe("docs content icons", () => {
  const uses = collectDocsIcons(DOCS_ROOT);

  it("finds icons to check", () => {
    assert.ok(uses.length > 0, "no icon found under docs/, so the path or the pattern is wrong");
  });

  it("names only icons that DOCS_ICONS or SIMPLE_ICONS holds", () => {
    const unknown = uses
      .filter(({ icon }) => !isDocsIconName(icon))
      .map(({ file, icon }) => `${file}: ${icon}`);

    assert.deepEqual(unknown, [], "Add the icon to docs-icons.ts or use a known one");
  });
});
