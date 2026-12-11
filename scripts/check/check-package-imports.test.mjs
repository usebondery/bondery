/**
 * Tests for `check-package-imports.mjs`: runtime imports in package source must be declared.
 *
 * The regression case is `@bondery/emails`, which listed `react` only in devDependencies and
 * peerDependencies. Its source imports `react` only as `import type`, but tsc emits
 * `react/jsx-runtime` for every `.tsx` module, so the API image failed to load it.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";

import { findViolations, packageNameOf, runtimeImports } from "./check-package-imports.mjs";

const EMAILS_REACT_RE = /packages\/emails\/src\/Welcome\.tsx imports "react"/u;
const ADD_REACT_RE = /Add "react" to "dependencies"/u;
const byName = (left, right) => Number(left > right) - Number(left < right);

describe("packageNameOf", () => {
  it("maps bare specifiers to package names and skips local ones", () => {
    assert.equal(packageNameOf("react/jsx-runtime"), "react");
    assert.equal(packageNameOf("@bondery/helpers/boot"), "@bondery/helpers");
    assert.equal(packageNameOf("#boot/report.js"), null);
    assert.equal(packageNameOf("../manifest.json"), null);
    assert.equal(packageNameOf("node:fs"), null);
    assert.equal(packageNameOf("fs"), null);
  });
});

describe("runtimeImports", () => {
  it("counts value, side-effect, re-export and dynamic imports", () => {
    const code = [
      'import { z } from "zod";',
      'import "server-only";',
      'export { a } from "pkg-a";',
      'export * from "pkg-b";',
      'const lazy = () => import("pkg-c");',
      "import {",
      "  multi,",
      '} from "pkg-d";',
    ].join("\n");
    assert.deepEqual([...runtimeImports(code, false)].sort(byName), [
      "pkg-a",
      "pkg-b",
      "pkg-c",
      "pkg-d",
      "server-only",
      "zod",
    ]);
  });

  it("skips type-only imports, and adds react for a .tsx module", () => {
    const code = 'import type { ReactNode } from "react";\nexport type { X } from "pkg-x";';
    assert.deepEqual([...runtimeImports(code, false)], []);
    assert.deepEqual([...runtimeImports(code, true)], ["react"]);
  });

  it("keeps an inline type import, which verbatimModuleSyntax emits as import {}", () => {
    assert.deepEqual([...runtimeImports('import { type A } from "pkg-a";', false)], ["pkg-a"]);
  });
});

describe("findViolations", () => {
  let root;

  function writeJson(path, value) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(value)}\n`);
  }

  function writeSource(path, code) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, code);
  }

  before(() => {
    root = mkdtempSync(join(tmpdir(), "bondery-package-imports-"));
    writeJson(join(root, "apps", "api", "package.json"), {
      dependencies: { "@bondery/emails": "workspace:*" },
    });
    // Loaded by the API: react only as a dev and peer dependency is the regression.
    writeJson(join(root, "packages", "emails", "package.json"), {
      dependencies: { "react-email": "1" },
      devDependencies: { react: "19", zod: "4" },
      name: "@bondery/emails",
      peerDependencies: { react: "19" },
    });
    writeSource(
      join(root, "packages", "emails", "src", "Welcome.tsx"),
      'import type { ReactElement } from "react";\nimport { Text } from "react-email";\nexport const W = (): ReactElement => <Text />;\n',
    );
    writeSource(
      join(root, "packages", "emails", "src", "Welcome.test.tsx"),
      'import { z } from "zod";\nexport const s = z.string();\n',
    );
    // Bundled by an app, not loaded by the API: peers count.
    writeJson(join(root, "packages", "mantine-next", "package.json"), {
      name: "@bondery/mantine-next",
      peerDependencies: { "@mantine/core": "9", react: "19" },
    });
    writeSource(
      join(root, "packages", "mantine-next", "src", "Button.tsx"),
      'import { Button as B } from "@mantine/core";\nexport const Button = () => <B />;\n',
    );
  });

  after(() => {
    if (root) {
      rmSync(root, { force: true, recursive: true });
    }
  });

  it("reports react in a package the API loads, and nothing for tests or bundled peers", () => {
    const violations = findViolations(root);
    assert.equal(violations.length, 1, violations.join("\n"));
    assert.match(violations[0], EMAILS_REACT_RE);
    assert.match(violations[0], ADD_REACT_RE);
  });
});
