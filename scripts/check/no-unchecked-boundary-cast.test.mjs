/** Regression tests for biome/plugins/no-unchecked-boundary-cast.grit. */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { lintWithPlugin, readRepoFile } from "./biome-plugin-harness.mjs";

const PLUGIN = "no-unchecked-boundary-cast.grit";
const MESSAGE_RE = /Nothing checks this data/u;
const REAL_FILE = "apps/webapp/src/lib/api/parseResponse.ts";
const MUTATED_FILE = "apps/webapp/src/lib/api/parseResponse-mutated.ts";

const body = (statement) => `export const f = async (text: any, r: any) => { ${statement} };`;

/** Each case: [name, path, statement, expected diagnostic count]. */
const CASES = [
  ["a cast of JSON.parse", "apps/api/src/a.ts", "return JSON.parse(text) as Row;", 1],
  ["a cast to a generic", "apps/mobile/src/b.ts", "return JSON.parse(text) as T;", 1],
  ["a bare JSON.parse", "apps/webapp/src/c.tsx", "const row = JSON.parse(text); use(row.id);", 1],
  ["a typed variable", "apps/api/src/d.ts", "const row: Row = JSON.parse(text);", 1],
  ["a reviver", "apps/api/src/e.ts", "return JSON.parse(text, revive);", 1],
  ["a cast of json()", "apps/website/src/f.ts", "return (await r.json()) as Row;", 1],
  ["a cast of json() in a package", "packages/db/src/g.ts", "return r.json() as Promise<Row>;", 1],
  ["a double cast", "apps/chrome-extension/src/h.ts", "return text as unknown as Row;", 1],
  ["an unknown cast", "apps/api/src/i.ts", "return JSON.parse(text) as unknown;", 0],
  ["an unknown const", "apps/api/src/j.ts", "const row: unknown = JSON.parse(text);", 0],
  ["an unknown body", "apps/api/src/l.ts", "const row = (await r.json()) as unknown;", 0],
  ["a copy", "apps/api/src/m.ts", "return JSON.parse(JSON.stringify(text));", 0],
  ["the helper", "apps/api/src/n.ts", 'return parseJson(text, schema, "source");', 0],
  ["a cast to const", "apps/api/src/o.ts", "return [text] as const;", 0],
  ["a test file", "apps/api/src/p.test.ts", "return JSON.parse(text) as Row;", 0],
  ["a test harness", "apps/api/src/test/q.ts", "return text as unknown as Row;", 0],
  ["a script", "scripts/dev/r.ts", "return JSON.parse(text) as Row;", 0],
];

let counts;

/** A function, so test bodies capture no `let`. */
const countOf = (path) => counts.get(path) ?? 0;

before(() => {
  const real = readRepoFile(REAL_FILE);
  // The line that this file had before the schemas: every webapp request went through it.
  const mutated = real.replace(
    "return parseJson(await response.text(), schema, source);",
    "return JSON.parse(await response.text()) as T;",
  );
  assert.notEqual(mutated, real, `${REAL_FILE} no longer parses a response this way`);

  counts = lintWithPlugin(PLUGIN, MESSAGE_RE, [
    ...CASES.map(([, path, statement]) => [path, body(statement)]),
    [REAL_FILE, real],
    [MUTATED_FILE, mutated],
  ]);
});

describe("no-unchecked-boundary-cast Biome plugin", () => {
  for (const [name, path, , expected] of CASES) {
    it(`reports ${expected} for ${name}`, () => {
      assert.equal(countOf(path), expected);
    });
  }

  it("passes the webapp transport and fails it with the old cast", () => {
    assert.equal(countOf(REAL_FILE), 0);
    assert.equal(countOf(MUTATED_FILE), 1);
  });
});
