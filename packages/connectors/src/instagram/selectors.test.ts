import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BIO_SELECTORS, profilePhotoSelector, S } from "#instagram/selectors.js";
import type { SelectorDef } from "#shared/selectors.js";

const KINDS = new Set(["risky", "stable", "test-hook"]);
const KEBAB_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const entries = Object.entries(S) as [string, SelectorDef][];

describe("instagram selector registry", () => {
  it("gives every entry a unique kebab-case id, a known kind and a selector", () => {
    for (const [, def] of entries) {
      assert.match(def.id, KEBAB_ID_RE);
      assert.ok(KINDS.has(def.kind), `${def.id} has unknown kind ${def.kind}`);
      assert.ok(def.selector.length > 0, `${def.id} has an empty selector`);
    }
    assert.equal(new Set(entries.map(([, def]) => def.id)).size, entries.length);
  });

  it("names each entry after its id", () => {
    const camelOf = (id: string) =>
      id.replace(/-(?<char>[a-z0-9])/gu, (_, c: string) => c.toUpperCase());
    for (const [key, def] of entries) {
      assert.equal(key, camelOf(def.id));
    }
  });

  it("marks the generated class selector risky and the bio selectors stable", () => {
    assert.equal(S.profileName.kind, "risky");
    for (const def of BIO_SELECTORS) {
      assert.equal(def.kind, "stable", def.id);
    }
  });

  it("tries the bio selectors in the order the extension did", () => {
    assert.deepEqual(
      BIO_SELECTORS.map((def) => def.selector),
      [
        "header section div[dir='auto'] span",
        "header div[dir='auto'] span",
        "section main header div[dir='auto'] span",
      ],
    );
  });
});

describe("profilePhotoSelector", () => {
  it("is risky and says it depends on the page language", () => {
    const def = profilePhotoSelector("mira.example");
    assert.equal(def.kind, "risky");
    assert.equal(def.note, "locale-dependent");
    assert.equal(def.selector, `img[alt="mira.example's profile picture"]`);
  });

  it("escapes quotes and backslashes so an odd username cannot break the selector", () => {
    assert.equal(
      profilePhotoSelector('a"b\\c').selector,
      `img[alt="a\\"b\\\\c's profile picture"]`,
    );
  });
});
