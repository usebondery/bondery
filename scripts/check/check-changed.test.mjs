import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { biomeBatchArgs, biomeWholeProjectCheckArgs, planChecks } from "./check-changed.mjs";

const names = (files, only) => planChecks(files, only).map((check) => check.name);

describe("planChecks", () => {
  it("always includes the stopgap wording and email image checks", () => {
    assert.deepEqual(names(["README.md"]), ["stopgap-wording", "email-images"]);
  });

  it("runs biome and types for app code", () => {
    const plan = names(["apps/api/src/main.ts"]);
    assert.ok(plan.includes("biome"));
    assert.ok(plan.includes("types"));
    assert.ok(plan.includes("api-errors"));
    assert.ok(plan.includes("openapi"));
  });

  it("scopes docs and i18n checks to their paths", () => {
    assert.ok(names(["docs/contributing/local-setup.mdx"]).includes("docs"));
    assert.ok(!names(["apps/api/src/main.ts"]).includes("docs"));
    assert.ok(names(["packages/translations/src/x.ts"]).includes("i18n"));
    assert.ok(!names(["apps/api/src/main.ts"]).includes("i18n"));
    assert.ok(
      names(["packages/translations/scripts/check-i18n-quality.mjs"]).includes(
        "check-script-tests",
      ),
    );
  });

  it("runs biome when a locale catalog changes", () => {
    assert.ok(names(["packages/translations/src/locales/en/common.json"]).includes("biome"));
  });

  it("tests the check scripts when they change", () => {
    assert.ok(names(["scripts/check/check-changed.mjs"]).includes("check-script-tests"));
    assert.ok(names(["scripts/dev/sync-agent-files.mjs"]).includes("check-script-tests"));
  });

  it("tests the sample-data tooling when the fixture corpus changes", () => {
    assert.ok(names(["packages/tests/sample-data/anonymize.mjs"]).includes("sample-data"));
    assert.ok(
      names(["packages/tests/sample-data/base-contact-values.json"]).includes("sample-data"),
    );
    assert.ok(!names(["apps/api/src/main.ts"]).includes("sample-data"));
  });

  it("runs the command registry tests when the webapp command module changes", () => {
    assert.ok(names(["apps/webapp/src/lib/commands/catalog.ts"]).includes("command-tests"));
    assert.ok(names(["apps/webapp/src/lib/commands/overlayGuard.ts"]).includes("command-tests"));
    assert.ok(
      !names(["apps/webapp/src/components/shell/CommandPalette.tsx"]).includes("command-tests"),
    );
  });

  it("runs the importer tests when a parser, a commit step, or the corpus changes", () => {
    assert.ok(names(["packages/tests/fixtures.mjs"]).includes("importer-tests"));
    assert.ok(
      names(["packages/tests/sample-data/samsung/contacts.vcf"]).includes("importer-tests"),
    );
    assert.ok(names(["apps/api/src/routes/import/vcard/parser.ts"]).includes("importer-tests"));
    assert.ok(names(["apps/api/src/domains/import/linkedin.ts"]).includes("importer-tests"));
    assert.ok(names(["apps/api/src/lib/integrations/mapy.ts"]).includes("importer-tests"));
    assert.ok(!names(["apps/api/src/routes/tags/index.ts"]).includes("importer-tests"));
  });

  it("lints and tests when a Biome plugin changes", () => {
    const plan = names(["biome/plugins/no-unsafe-secret-compare.grit"]);
    assert.ok(plan.includes("biome"));
    assert.ok(plan.includes("check-script-tests"));
    assert.ok(plan.includes("diagnostic-messages"));
  });

  it("checks diagnostic wording when a check script changes", () => {
    assert.ok(names(["scripts/check/check-docs-links.mjs"]).includes("diagnostic-messages"));
    assert.ok(!names(["docs/api/index.mdx"]).includes("diagnostic-messages"));
  });

  it("writes Biome fixes on the changed files and never on the whole tree", () => {
    const args = biomeBatchArgs(["apps/api/src/a.ts", "packages/schemas/src/b.ts"]);
    assert.ok(args.includes("--write"));
    assert.ok(args.includes("apps/api/src/a.ts"));
    assert.ok(!args.includes("."));
    assert.ok(!biomeWholeProjectCheckArgs().includes("--write"));
    assert.equal(biomeWholeProjectCheckArgs().at(-1), ".");
  });

  it("checks package exports when a package's source or manifest changes", () => {
    assert.ok(names(["packages/helpers/src/features/analytics.ts"]).includes("package-exports"));
    assert.ok(names(["packages/schemas/package.json"]).includes("package-exports"));
    assert.ok(names(["scripts/pkg/sync-package-exports.mjs"]).includes("package-exports"));
    assert.ok(!names(["apps/api/src/main.ts"]).includes("package-exports"));
  });

  it("checks the generated feature files when the registry, the manifest or an output changes", () => {
    for (const file of [
      "packages/helpers/src/features/registry.ts",
      "packages/helpers/src/env/manifest-entries-api-secrets.ts",
      "packages/schemas/src/features/constants.ts",
      "docs/deploy/features.mdx",
      "biome/plugins/no-feature-env-read.grit",
      "scripts/pkg/generate-feature-registry.mjs",
    ]) {
      assert.ok(names([file]).includes("feature-registry"), file);
    }
    assert.ok(!names(["apps/api/src/main.ts"]).includes("feature-registry"));
    assert.ok(!names(["docs/deploy/configuration.mdx"]).includes("feature-registry"));
  });

  it("runs the feature registry check after the read-only checks, because it compiles helpers", () => {
    const check = planChecks(["packages/helpers/src/features/registry.ts"]).find(
      (candidate) => candidate.name === "feature-registry",
    );
    assert.equal(check?.mutatesDist, true);
  });

  it("honours --only", () => {
    assert.deepEqual(names(["apps/api/src/main.ts"], ["biome"]), ["biome"]);
  });

  it("checks tsconfig extends for a tsconfig path and not for an unrelated md file", () => {
    assert.ok(names(["apps/webapp/tsconfig.json"]).includes("tsconfig-extends"));
    assert.ok(names(["packages/typescript-config/base.json"]).includes("tsconfig-extends"));
    assert.ok(!names(["README.md"]).includes("tsconfig-extends"));
  });

  it("checks CI turbo use for workflows, Dockerfiles, and the root package.json", () => {
    assert.ok(names([".github/workflows/verify.yml"]).includes("ci-turbo"));
    assert.ok(names(["apps/api/Dockerfile"]).includes("ci-turbo"));
    assert.ok(names(["package.json"]).includes("ci-turbo"));
    assert.ok(!names(["apps/api/package.json"]).includes("ci-turbo"));
  });

  it("checks the GitHub Actions lockfile when a workflow changes", () => {
    assert.ok(names([".github/workflows/verify.yml"]).includes("actions-lock"));
    assert.ok(!names(["apps/api/src/main.ts"]).includes("actions-lock"));
  });
});
