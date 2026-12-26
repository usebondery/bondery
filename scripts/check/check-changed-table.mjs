/**
 * Check table and Biome file matchers for `check-changed.mjs`.
 * Split out so the runner stays under the 500-line file limit.
 */

const AGENTS_CLAUDE_CURSOR_RE = /^\.(?:agents|claude|cursor)\//u;
const TSCONFIG_JSON_RE = /(?:^|\/)tsconfig[^/]*\.json$/u;

/**
 * Inputs of the package exports check: any package's source or manifest, and the generator.
 * Source counts because a new module needs a new subpath entry.
 */
const PACKAGE_EXPORTS_INPUT_RE =
  /^(?:packages\/[^/]+\/(?:src\/|package\.json$)|scripts\/pkg\/sync-package-exports\.mjs$)/u;

/**
 * Inputs of the feature registry check: the registry, the env manifest it reads, the wire
 * vocabulary, the two generated files and their generator.
 */
const FEATURE_REGISTRY_INPUT_RE =
  /^(?:packages\/helpers\/src\/(?:features|env)\/|packages\/schemas\/src\/features\/|docs\/deploy\/features\.mdx$|biome\/plugins\/no-feature-env-read\.grit$|scripts\/pkg\/(?:generate-feature-registry|feature-docs-copy)\.mjs$)/u;

const BIOME_FILES = /\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts|json|jsonc|css|html)$/u;
const CODE_AREAS = /^(?:apps|packages)\//u;

/** Apply safe fixes on the files this diff touched. Never pass `.` with `--write`. */
const BIOME_WRITE_ARGS = [
  "check",
  "--write",
  "--no-errors-on-unmatched",
  "--files-ignore-unknown=true",
];

/**
 * Check table. `when` decides from the changed paths whether the check applies. Order is the
 * display order, not the run order: everything runs in parallel.
 *
 * `mutatesDist` marks checks that rebuild package `dist` folders. They run one at a time after the
 * read-only checks, because a parallel typecheck would read a half-deleted `dist` and fail at random.
 *
 * @type {{ mutatesDist?: boolean, name: string, when: (files: string[]) => boolean, command: "biome" | "node" | "pnpm", args: (files: string[], base: string) => string[] }[]}
 */
const CHECKS = [
  {
    args: (files) => [...BIOME_WRITE_ARGS, ...files.filter(isBiomeFile)],
    command: "biome",
    name: "biome",
    when: (files) => files.some((file) => isBiomeFile(file) || isBiomeRuleFile(file)),
  },
  {
    args: (_files, base) => ["scripts/check/check-no-workarounds.mjs", "--worktree", base],
    command: "node",
    name: "stopgap-wording",
    when: () => true,
  },
  {
    args: (_files, base) => ["exec", "turbo", "run", "check:types", `--filter=...[${base}]`],
    command: "pnpm",
    name: "types",
    when: (files) => files.some((file) => CODE_AREAS.test(file) && !file.endsWith(".md")),
  },
  {
    args: () => ["run", "test:check-scripts"],
    command: "pnpm",
    name: "check-script-tests",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("scripts/check/") ||
          file.startsWith("scripts/dev/") ||
          file.startsWith("scripts/pkg/") ||
          file.startsWith("scripts/release/") ||
          file.startsWith("biome/plugins/") ||
          file.startsWith(".agents/skills/bondery-i18n/scripts/"),
      ),
  },
  {
    args: () => ["run", "test:sample-data"],
    command: "pnpm",
    name: "sample-data",
    when: (files) =>
      files.some((file) => file.startsWith("packages/tests/") && !file.endsWith("package.json")),
  },
  {
    // The importer tests read the corpus through `@bondery/test-fixtures`, so a change to that
    // package can break them just as the API import code can.
    args: () => ["run", "test:importers"],
    command: "pnpm",
    name: "importer-tests",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("packages/tests/") ||
          file.startsWith("apps/api/src/routes/import/") ||
          file.startsWith("apps/api/src/domains/import/") ||
          file.startsWith("apps/api/src/lib/integrations/mapy.ts"),
      ),
  },
  {
    // The connector tests run against the compiled package, so they rebuild `dist`. The LinkedIn
    // handle helpers moved to `@bondery/helpers`, and the connector tests cover them too.
    args: () => ["run", "test:connectors"],
    command: "pnpm",
    mutatesDist: true,
    name: "connector-tests",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("packages/connectors/") ||
          file.startsWith("packages/helpers/src/platform/linkedin-handle"),
      ),
  },
  {
    // CSS selector strings belong in the registry, so a parser change cannot hide one inline.
    args: () => ["run", "check:connector-selectors"],
    command: "pnpm",
    name: "connector-selectors",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("packages/connectors/src/") ||
          file.startsWith("scripts/check/check-connector-selectors"),
      ),
  },
  {
    args: () => ["run", "check:agent-files"],
    command: "pnpm",
    name: "agent-files",
    when: (files) => files.some((file) => AGENTS_CLAUDE_CURSOR_RE.test(file)),
  },
  {
    args: () => ["run", "check:package-imports"],
    command: "pnpm",
    name: "package-imports",
    when: (files) => files.some((file) => file.endsWith("package.json") || CODE_AREAS.test(file)),
  },
  {
    // Read-only and fast. tsc cannot catch a missing subpath export, so this is the only guard.
    args: () => ["run", "check:package-exports"],
    command: "pnpm",
    name: "package-exports",
    when: (files) => files.some((file) => PACKAGE_EXPORTS_INPUT_RE.test(file)),
  },
  {
    // Compiles `@bondery/helpers` first so it reads the registry as it stands, then compares the
    // generated docs page and Grit rule with the files on disk.
    args: () => ["run", "check:feature-registry"],
    command: "pnpm",
    mutatesDist: true,
    name: "feature-registry",
    when: (files) => files.some((file) => FEATURE_REGISTRY_INPUT_RE.test(file)),
  },
  {
    // Read-only and fast: workflows, actions, and Dockerfiles keep turbo builds on the remote cache.
    args: () => ["run", "check:ci-turbo"],
    command: "pnpm",
    name: "ci-turbo",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith(".github/") || file.endsWith("/Dockerfile") || file === "package.json",
      ),
  },
  {
    // Offline lockfile coverage. CI uses `--verify` through the dedicated actions-lock job.
    args: () => ["run", "check:actions-lock"],
    command: "pnpm",
    name: "actions-lock",
    when: (files) => files.some((file) => file.startsWith(".github/")),
  },
  {
    args: () => ["run", "check:tsconfig-extends"],
    command: "pnpm",
    name: "tsconfig-extends",
    when: (files) =>
      files.some(
        (file) => TSCONFIG_JSON_RE.test(file) || file.startsWith("packages/typescript-config/"),
      ),
  },
  {
    args: () => ["run", "check:html-parser"],
    command: "pnpm",
    name: "html-parser",
    when: (files) => files.some((file) => file.startsWith("scripts/check/")),
  },
  {
    args: () => ["run", "check:input-safety"],
    command: "pnpm",
    name: "input-safety",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("apps/api/src/") ||
          file.startsWith("scripts/check/check-input-safety") ||
          file.startsWith("biome/plugins/"),
      ),
  },
  {
    args: () => ["run", "check:diagnostic-messages"],
    command: "pnpm",
    name: "diagnostic-messages",
    when: (files) =>
      files.some((file) => file.startsWith("scripts/check/") || file.startsWith("biome/plugins/")),
  },
  {
    args: () => ["run", "check:docs"],
    command: "pnpm",
    name: "docs",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("docs/") ||
          file === "scripts/pkg/generate-doc-links.mjs" ||
          file === "packages/helpers/src/docs/doc-links.generated.ts",
      ),
  },
  {
    args: () => ["run", "check:i18n"],
    command: "pnpm",
    mutatesDist: true,
    name: "i18n",
    when: (files) => files.some((file) => file.startsWith("packages/translations/")),
  },
  {
    args: () => ["run", "check:api-errors"],
    command: "pnpm",
    mutatesDist: true,
    name: "api-errors",
    when: (files) =>
      files.some(
        (file) => file.startsWith("apps/api/src/") || file.startsWith("packages/schemas/src/"),
      ),
  },
  {
    args: () => ["run", "check:openapi"],
    command: "pnpm",
    mutatesDist: true,
    name: "openapi",
    when: (files) =>
      files.some(
        (file) => file.startsWith("apps/api/src/") || file.startsWith("packages/schemas/src/"),
      ),
  },
  {
    args: () => ["run", "check:bridge-schemas"],
    command: "pnpm",
    mutatesDist: true,
    name: "bridge-schemas",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("packages/schemas/src/bridge/") ||
          file.startsWith("apps/bridge/src-tauri/schemas/") ||
          file === "scripts/pkg/export-bridge-json-schema.mjs" ||
          file.startsWith("scripts/check/check-bridge-schemas"),
      ),
  },
  {
    args: () => ["run", "check:bridge-tray-icons"],
    command: "pnpm",
    name: "bridge-tray-icons",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("apps/bridge/src-tauri/icons/tray/") ||
          file.startsWith("apps/bridge/src-tauri/icons/overlay/") ||
          file.startsWith("apps/bridge/src/assets/tray/") ||
          file === "packages/branding/src/assets/icon.svg" ||
          file === "packages/branding/src/colors.ts" ||
          file === "scripts/pkg/generate-bridge-tray-icons.mjs" ||
          file.startsWith("scripts/check/check-bridge-tray-icons"),
      ),
  },
  {
    args: () => ["scripts/check/check-bridge-rust.mjs"],
    command: "node",
    name: "bridge-rust",
    when: (files) => files.some((file) => file.startsWith("apps/bridge/src-tauri/")),
  },
  {
    args: () => ["run", "check:security-headers"],
    command: "pnpm",
    name: "security-headers",
    when: (files) =>
      files.some(
        (file) =>
          file === "apps/bridge/index.html" ||
          file === "apps/bridge/src-tauri/tauri.conf.json" ||
          file === "scripts/check/check-security-headers.mjs" ||
          file.startsWith("packages/helpers/src/security/") ||
          file === "apps/webapp/src/proxy.ts" ||
          file === "apps/website/src/proxy.ts" ||
          file.startsWith("apps/webapp/src/lib/security/") ||
          file.startsWith("apps/website/src/lib/security/"),
      ),
  },
  {
    args: () => ["run", "env:check"],
    command: "pnpm",
    mutatesDist: true,
    name: "env",
    when: (files) =>
      files.some(
        (file) => file.startsWith("packages/helpers/src/env/") || file.startsWith("scripts/env/"),
      ),
  },
];

function isBiomeFile(file) {
  return BIOME_FILES.test(file);
}

/** Biome config or a GritQL plugin: a change can add errors to files the diff did not touch. */
function isBiomeRuleFile(file) {
  return file === "biome.json" || file.startsWith("biome/plugins/");
}

export {
  AGENTS_CLAUDE_CURSOR_RE,
  BIOME_FILES,
  BIOME_WRITE_ARGS,
  CHECKS,
  CODE_AREAS,
  FEATURE_REGISTRY_INPUT_RE,
  isBiomeFile,
  isBiomeRuleFile,
  PACKAGE_EXPORTS_INPUT_RE,
  TSCONFIG_JSON_RE,
};
