import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  findRegistryProblems,
  findViolations,
  isRegistryPath,
  isScannedPath,
} from "./check-connector-selectors.mjs";

const LINE_2_MESSAGE_RE = /sections\/bio\.ts:2 /u;
const LINE_4_MESSAGE_RE = /bio\.ts:4 /u;
const REGISTRY_HINT_RE = /selectors\.ts/u;
const OK_RE = /check-connector-selectors: ok/u;
const PATH = "packages/connectors/src/linkedin/scrape/sections/bio.ts";
const violationsOf = (source) => findViolations(source, PATH);

describe("findViolations", () => {
  it("rejects a string literal passed to each DOM query", () => {
    for (const call of ["querySelector", "querySelectorAll", "closest", "matches"]) {
      const source = `const found = root.${call}("div.card");\n`;
      assert.equal(violationsOf(source).length, 1, call);
    }
  });

  it("rejects single-quoted and template literals, and a type argument before the call", () => {
    assert.equal(violationsOf("root.querySelector('main');").length, 1);
    assert.equal(violationsOf("root.querySelector(`main`);").length, 1);
    assert.equal(violationsOf('root.querySelector<HTMLImageElement>("img");').length, 1);
    assert.equal(violationsOf(`root.querySelector(\`a[href*='\${id}']\`);`).length, 1);
  });

  it("rejects a literal on the line after the opening parenthesis", () => {
    assert.equal(violationsOf('root.querySelectorAll(\n  "li",\n);').length, 1);
  });

  it("rejects a CSS attribute selector held in a constant", () => {
    assert.equal(violationsOf("const key = '[componentkey*=\"Topcard\"]';").length, 1);
    assert.equal(violationsOf('const hook = "[data-testid=\\"box\\"]";').length, 1);
    assert.equal(violationsOf('const wide = "section:has(#about)";').length, 1);
  });

  it("names the file and the line", () => {
    const [message] = violationsOf('const a = 1;\nroot.querySelector("main");\n');
    assert.match(message, LINE_2_MESSAGE_RE);
    assert.match(message, REGISTRY_HINT_RE);
  });

  it("accepts a registry entry and a variable", () => {
    assert.deepEqual(violationsOf("root.querySelector(S.topcard.selector);"), []);
    assert.deepEqual(violationsOf("root.querySelectorAll(selector);"), []);
    assert.deepEqual(violationsOf("root.closest(S.section.selector);"), []);
  });

  it("accepts log text and square brackets that are not selectors", () => {
    assert.deepEqual(violationsOf('log.warn("[linkedin][scrape] failed");'), []);
    assert.deepEqual(violationsOf("const first = items[0];"), []);
    assert.deepEqual(violationsOf('const label = "[0]";'), []);
  });

  it("ignores comments", () => {
    const source = '// root.querySelector("main")\n/* root.closest("div") */\nconst a = 1;\n';
    assert.deepEqual(violationsOf(source), []);
  });

  it("does not read a quote inside a regular expression as a string", () => {
    const source = `const QUOTE_RE = /"/;\nroot.querySelector("main");\n`;
    assert.equal(violationsOf(source).length, 1);
  });

  it("reads the code after a template literal with a nested expression", () => {
    const source = `const a = \`x \${\`y \${1}\`} z\`;\nroot.matches('p');\n`;
    const [message] = violationsOf(source);
    assert.match(message, LINE_2_MESSAGE_RE);
  });

  it("reports the line of a literal after a multi-line comment", () => {
    const source = '/**\n * note\n */\nroot.querySelector("main");\n';
    assert.match(violationsOf(source)[0], LINE_4_MESSAGE_RE);
  });
});

const LINKEDIN_REGISTRY = "packages/connectors/src/linkedin/scrape/selectors.ts";
const INSTAGRAM_REGISTRY = "packages/connectors/src/instagram/selectors.ts";
const ZERO_REGISTRIES_RE = /instagram holds 0 selectors\.ts files \(none\)/u;
const TWO_REGISTRIES_RE = /instagram holds 2 selectors\.ts files/u;

describe("isScannedPath", () => {
  it("skips each network registry, tests, declaration files and fixtures", () => {
    assert.equal(isScannedPath(LINKEDIN_REGISTRY), false);
    assert.equal(isScannedPath(INSTAGRAM_REGISTRY), false);
    assert.equal(isScannedPath("packages/connectors/src/linkedin/scrape/a.test.ts"), false);
    assert.equal(isScannedPath("packages/connectors/src/linkedin/scrape/a.d.ts"), false);
    assert.equal(
      isScannedPath("packages/connectors/src/linkedin/scrape/__fixtures__/memoryHost.ts"),
      false,
    );
  });

  it("scans other source files in every network", () => {
    assert.equal(isScannedPath("packages/connectors/src/linkedin/scrape/sduiProfile.ts"), true);
    assert.equal(isScannedPath("packages/connectors/src/linkedin/scrape/transport/live.ts"), true);
    assert.equal(isScannedPath("packages/connectors/src/instagram/profile/snapshot.ts"), true);
  });

  it("scans the shared folder, which is not a network and has no registry", () => {
    assert.equal(isRegistryPath("packages/connectors/src/shared/selectors.ts"), false);
    assert.equal(isScannedPath("packages/connectors/src/shared/selectors.ts"), true);
  });

  it("does not exempt a registry-named file from another network's folder", () => {
    assert.equal(isScannedPath("packages/connectors/src/selectors.ts"), true);
  });
});

describe("findRegistryProblems", () => {
  const files = (...extra) => [
    LINKEDIN_REGISTRY,
    "packages/connectors/src/linkedin/index.ts",
    "packages/connectors/src/shared/text.ts",
    ...extra,
  ];

  it("accepts one registry per network", () => {
    assert.deepEqual(
      findRegistryProblems(files(INSTAGRAM_REGISTRY, "packages/connectors/src/instagram/a.ts")),
      [],
    );
  });

  it("fails a network with no registry", () => {
    const problems = findRegistryProblems(files("packages/connectors/src/instagram/a.ts"));
    assert.equal(problems.length, 1);
    assert.match(problems[0], ZERO_REGISTRIES_RE);
  });

  it("fails a network with two registries", () => {
    const problems = findRegistryProblems(
      files(INSTAGRAM_REGISTRY, "packages/connectors/src/instagram/profile/selectors.ts"),
    );
    assert.equal(problems.length, 1);
    assert.match(problems[0], TWO_REGISTRIES_RE);
  });
});

describe("a planted selector in the Instagram folder", () => {
  const planted = 'const name = document.querySelector(".x1lliihq");\n';

  it("fails outside the Instagram registry", () => {
    const path = "packages/connectors/src/instagram/profile/snapshot.ts";
    assert.equal(isScannedPath(path), true);
    assert.equal(findViolations(planted, path).length, 1);
    assert.equal(findViolations("const key = 'img[alt=\"x\"]';", path).length, 1);
  });
});

describe("the real parser source", () => {
  const parserPath = "packages/connectors/src/linkedin/scrape/sduiProfile.ts";
  const parser = readFileSync(new URL(`../../${parserPath}`, import.meta.url), "utf8");

  it("passes while it takes its selectors from the registry", () => {
    assert.deepEqual(findViolations(parser, parserPath), []);
  });

  it("fails once the registry entries are inlined again", () => {
    const inlined = parser.replaceAll(/S\.(?:topcard|h1|paragraph)\.selector/gu, '"inlined"');
    assert.ok(findViolations(inlined, parserPath).length > 0);
  });
});

describe("the connectors package", () => {
  it("holds no CSS selector outside the registry", () => {
    const script = fileURLToPath(new URL("./check-connector-selectors.mjs", import.meta.url));
    const output = execFileSync("node", [script], { encoding: "utf8" });
    assert.match(output, OK_RE);
  });
});
