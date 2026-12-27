#!/usr/bin/env node
/**
 * Propagate root package.json version to workspace packages, mobile native fields and the
 * Cargo workspace of Bondery Bridge.
 * Derives MIN_EXTENSION_VERSION from scripts/pkg/live-extension-version.json, the extension
 * version live in the Chrome Web Store (never a git tag: a tag can exist for a release that
 * never shipped). Stamps the compose image default tag with the production pin.
 * Regenerates env examples via env:sync (deploy pin stays last production CalVer).
 * In write mode, run the LLM plugin builder so both generated manifests match.
 * --check does not write.
 * --check does not run the builder.
 *
 *   pnpm run sync-version
 *   pnpm run sync-version -- --check   # dry-run; exit 1 on drift
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { infraPinCalver, parseCalver, readGitTags, toCoreCalver } from "./calver.mjs";
import { formatWrittenFiles, writeFormattedJson } from "./write-formatted-json.mjs";

const VERSION_RE = /version:\s*"[^"]*"/u;
const VERSIONNAME_RE = /versionName\s+"[^"]*"/u;
const CARGO_WORKSPACE_VERSION_RE = /(?<before>\[workspace\.package\]\r?\nversion = ")[^"]*/u;
/** The lock entries of the two Bridge crates. Cargo with `--locked` refuses an old version there. */
const CARGO_LOCK_VERSION_RE =
  /(?<before>name = "(?:bondery-bridge|bridge-core)"\r?\nversion = ")[^"]*/gu;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const checkOnly = process.argv.includes("--check");

const PACKAGE_JSON_PATHS = [
  "package.json",
  "apps/api/package.json",
  "apps/bridge/package.json",
  "apps/webapp/package.json",
  "apps/chrome-extension/package.json",
  "apps/website/package.json",
  "apps/mobile/package.json",
  "packages/branding/package.json",
  "packages/connectors/package.json",
  "packages/db/package.json",
  "packages/emails/package.json",
  "packages/helpers/package.json",
  "packages/mantine-next/package.json",
  "packages/openapi-spec/package.json",
  "packages/schemas/package.json",
  "packages/tests/package.json",
  "packages/translations/package.json",
  "packages/typescript-config/package.json",
  "packages/vcard/package.json",
];

const LIVE_EXTENSION_RECORD = "scripts/pkg/live-extension-version.json";
const COMPOSE_FILES = [
  "deploy/bondery/docker-compose.yml",
  "deploy/bondery/docker-compose.production.yml",
  "deploy/bondery/docker-compose.self-hosted.yml",
];
/** `image: ghcr.io/usebondery/(api|webapp):${BONDERY_INFRA_VERSION:-<default>}` */
const COMPOSE_IMAGE_DEFAULT_RE =
  /(?<group1>ghcr\.io\/usebondery\/(?:api|webapp):\$\{BONDERY_INFRA_VERSION:-)[^}]*(?<group2>\})/gu;
const MIN_EXTENSION_VERSION_RE = /export const MIN_EXTENSION_VERSION: string = "[^"]*";/u;

function readRootVersion() {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const version = pkg.version?.trim();
  if (!version) {
    console.error("Invalid root package.json version: (missing)");
    process.exitCode = 1;
    return;
  }
  try {
    parseCalver(version);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
    return;
  }
  return version;
}

function updatePackageJsonVersion(relPath, version) {
  const abs = join(root, relPath);
  const pkg = JSON.parse(readFileSync(abs, "utf8"));
  if (pkg.version === version) {
    return false;
  }
  if (!checkOnly) {
    pkg.version = version;
    writeFormattedJson(abs, pkg, { cwd: root });
  }
  return true;
}

function updateMobileAppConfig(nativeVersion) {
  const rel = "apps/mobile/app.config.ts";
  const abs = join(root, rel);
  const content = readFileSync(abs, "utf8");
  const pattern = VERSION_RE;
  const next = `version: "${nativeVersion}"`;
  if (!pattern.test(content)) {
    throw new Error(`Could not find expo version in ${rel}`);
  }
  const updated = content.replace(pattern, next);
  if (updated === content) {
    return false;
  }
  if (!checkOnly) {
    writeFileSync(abs, updated);
  }
  return true;
}

function updateAndroidVersionName(nativeVersion) {
  const rel = "apps/mobile/android/app/build.gradle";
  const abs = join(root, rel);
  const content = readFileSync(abs, "utf8");
  const pattern = VERSIONNAME_RE;
  const next = `versionName "${nativeVersion}"`;
  if (!pattern.test(content)) {
    throw new Error(`Could not find versionName in ${rel}`);
  }
  const updated = content.replace(pattern, next);
  if (updated === content) {
    return false;
  }
  if (!checkOnly) {
    writeFileSync(abs, updated);
  }
  return true;
}

/** Tauri, the package and the version header all read the Cargo version of the Bridge. */
function updateBridgeCargoVersion(nativeVersion) {
  const targets = [
    ["apps/bridge/src-tauri/Cargo.toml", CARGO_WORKSPACE_VERSION_RE],
    ["apps/bridge/src-tauri/Cargo.lock", CARGO_LOCK_VERSION_RE],
  ];
  const changed = [];
  for (const [rel, pattern] of targets) {
    const abs = join(root, rel);
    const content = readFileSync(abs, "utf8");
    if (content.search(pattern) === -1) {
      throw new Error(`Could not find the Bridge version in ${rel}`);
    }
    const updated = content.replace(pattern, (_match, before) => `${before}${nativeVersion}`);
    if (updated === content) {
      continue;
    }
    changed.push(rel);
    if (!checkOnly) {
      writeFileSync(abs, updated);
    }
  }
  return changed;
}

function updateServerJsonVersion(version) {
  const rel = "server.json";
  const abs = join(root, rel);
  const server = JSON.parse(readFileSync(abs, "utf8"));
  if (server.version === version) {
    return false;
  }
  if (!checkOnly) {
    server.version = version;
    writeFormattedJson(abs, server, { cwd: root });
  }
  return true;
}

/** Write mode only. Plugin version checks live in check:llm-plugins. */
function buildLlmPlugins() {
  execSync("node scripts/pkg/build-llm-plugins.mjs", {
    cwd: root,
    stdio: "inherit",
  });
}

/**
 * The extension version live in the Chrome Web Store, from the checked-in record. A release that
 * is tagged but never published does not move it, so MIN_EXTENSION_VERSION never rejects an
 * extension that users can still install. `pnpm run release:record-extension` updates it.
 */
function readLiveExtensionVersion() {
  const record = JSON.parse(readFileSync(join(root, LIVE_EXTENSION_RECORD), "utf8"));
  const version = typeof record.version === "string" ? record.version.trim() : "";
  parseCalver(version);
  return version;
}

/**
 * Compose runs the release images at the production version by default, so a checkout of
 * vX.Y.Z runs X.Y.Z and never a floating tag that moves on its own schedule.
 */
function updateComposeImageDefaults(pin) {
  const changed = [];
  for (const rel of COMPOSE_FILES) {
    const abs = join(root, rel);
    const content = readFileSync(abs, "utf8");
    const updated = content.replace(
      COMPOSE_IMAGE_DEFAULT_RE,
      (_match, before, after) => `${before}${pin}${after}`,
    );
    if (updated === content) {
      continue;
    }
    changed.push(rel);
    if (!checkOnly) {
      writeFileSync(abs, updated);
    }
  }
  return changed;
}

function updateMinExtensionVersion(minVersion) {
  const rel = "packages/helpers/src/globals/paths.ts";
  const abs = join(root, rel);
  const content = readFileSync(abs, "utf8");
  if (!MIN_EXTENSION_VERSION_RE.test(content)) {
    throw new Error(`Could not find MIN_EXTENSION_VERSION in ${rel}`);
  }
  const next = `export const MIN_EXTENSION_VERSION: string = "${minVersion}";`;
  const updated = content.replace(MIN_EXTENSION_VERSION_RE, next);
  if (updated === content) {
    return false;
  }
  if (!checkOnly) {
    writeFileSync(abs, updated);
  }
  return true;
}

function main() {
  const version = readRootVersion();
  const nativeVersion = toCoreCalver(version);
  const minVersion = readLiveExtensionVersion();
  const infraPin = infraPinCalver(version, readGitTags(root));
  const changes = [];

  for (const rel of PACKAGE_JSON_PATHS) {
    if (updatePackageJsonVersion(rel, version)) {
      changes.push(rel);
    }
  }
  if (updateMobileAppConfig(nativeVersion)) {
    changes.push("apps/mobile/app.config.ts");
  }
  if (updateAndroidVersionName(nativeVersion)) {
    changes.push("apps/mobile/android/app/build.gradle");
  }
  changes.push(...updateBridgeCargoVersion(nativeVersion));
  if (updateMinExtensionVersion(minVersion)) {
    changes.push("packages/helpers/src/globals/paths.ts");
  }
  if (updateServerJsonVersion(version)) {
    changes.push("server.json");
  }
  changes.push(...updateComposeImageDefaults(infraPin));

  if (checkOnly) {
    if (changes.length > 0) {
      console.error("Version drift detected (run pnpm run sync-version):");
      for (const path of changes) {
        console.error(`  - ${path}`);
      }
      process.exitCode = 1;
      return;
    }
    console.log(
      `All version targets match root ${version} (MIN ${minVersion}, native ${nativeVersion})`,
    );
    return;
  }

  // Always format, not only when a version changed. A run that changes nothing
  // still repairs a JSON file left misformatted by an earlier generator, so the
  // next `pnpm check` cannot fail on formatting this script is responsible for.
  formatWrittenFiles(
    PACKAGE_JSON_PATHS.map((rel) => join(root, rel)).concat([join(root, "server.json")]),
    { cwd: root },
  );

  if (changes.length > 0) {
    console.log(`Synced version ${version} (MIN ${minVersion}, native ${nativeVersion}) to:`);
    for (const path of changes) {
      console.log(`  - ${path}`);
    }
    execSync("pnpm run env:sync", { cwd: root, stdio: "inherit" });
  } else {
    console.log(`Version ${version} already synced across targets (MIN ${minVersion})`);
  }

  buildLlmPlugins();
}

main();
