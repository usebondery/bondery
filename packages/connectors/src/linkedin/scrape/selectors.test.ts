import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { S } from "#linkedin/scrape/selectors.js";
import type { SelectorDef } from "#shared/selectors.js";

const KINDS = new Set(["risky", "stable", "test-hook"]);
const KEBAB_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const entries = Object.entries(S) as [string, SelectorDef][];

describe("selector registry", () => {
  it("gives every entry a unique kebab-case id, a known kind and a selector", () => {
    for (const [, def] of entries) {
      assert.match(def.id, KEBAB_ID_RE);
      assert.ok(KINDS.has(def.kind), `${def.id} has unknown kind ${def.kind}`);
      assert.ok(def.selector.length > 0, `${def.id} has an empty selector`);
    }
    assert.equal(new Set(entries.map(([, def]) => def.id)).size, entries.length);
    assert.equal(new Set(entries.map(([, def]) => def.selector)).size, entries.length);
  });

  it("names each entry after its id", () => {
    const camelOf = (id: string) =>
      id.replace(/-(?<char>[a-z0-9])/gu, (_, c: string) => c.toUpperCase());
    for (const [key, def] of entries) {
      assert.equal(key, camelOf(def.id));
    }
  });

  it("marks componentkey, class and legacy id selectors risky", () => {
    const generated = entries.filter(
      ([, def]) =>
        def.selector.includes("componentkey") ||
        def.selector.includes("artdeco") ||
        def.selector.startsWith("#") ||
        def.selector.includes("(#"),
    );
    assert.ok(generated.length > 0);
    for (const [, def] of generated) {
      assert.equal(def.kind, "risky", def.id);
    }
  });

  it("marks data-testid and data-anonymize hooks as test hooks", () => {
    const hooks = entries.filter(
      ([, def]) => def.selector.includes("data-testid") || def.selector.includes("data-anonymize"),
    );
    assert.ok(hooks.length > 0);
    for (const [, def] of hooks) {
      assert.equal(def.kind, "test-hook", def.id);
    }
  });
});
