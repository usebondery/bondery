#!/usr/bin/env node
/**
 * Mechanical checks for deploy/ops/docker-compose.yml:
 * - website must enable Traefik with BONDERY_INFRA_WEBSITE_DOMAIN
 * - Traefik router names and the dokploy-network alias interpolate BONDERY_INFRA_TRAEFIK_PREFIX
 * - public URLs must be derived from domain vars
 * - Plausible site domain must come from the marketing hostname, host from the CE hostname
 * - must not reference PRIVATE_* / BONDERY_PRIVATE_* or use env_file
 * - image must use BONDERY_INFRA_WEBSITE_IMAGE_TAG with production default
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SERVICE_BLOCK_NEXT_RE = /^ {2}[a-zA-Z0-9_-]+:\s*$/mu;
const ENV_FILE_RE = /^\s*env_file:/mu;
const TRAEFIK_ENABLE_RE = /traefik\.enable=true/u;
const HARDCODED_WEBSITE_ROUTER_RE = /traefik\.http\.routers\.bondery-website/u;
const WEBSITE_NETWORK_ALIAS_RE = /BONDERY_INFRA_TRAEFIK_PREFIX:-bondery\}-website/u;
const PUBLIC_API_URL_RE = /BONDERY_PUBLIC_API_URL:\s*https:\/\/\$\{BONDERY_INFRA_API_DOMAIN/u;
const PUBLIC_WEBAPP_URL_RE =
  /BONDERY_PUBLIC_WEBAPP_URL:\s*https:\/\/\$\{BONDERY_INFRA_WEBAPP_DOMAIN/u;
const PUBLIC_WEBSITE_URL_RE =
  /BONDERY_PUBLIC_WEBSITE_URL:\s*https:\/\/\$\{BONDERY_INFRA_WEBSITE_DOMAIN/u;
const PUBLIC_PLAUSIBLE_DOMAIN_RE =
  /BONDERY_PUBLIC_PLAUSIBLE_DOMAIN:\s*\$\{BONDERY_INFRA_WEBSITE_DOMAIN/u;
const PUBLIC_PLAUSIBLE_HOST_RE =
  /BONDERY_PUBLIC_PLAUSIBLE_HOST:\s*https:\/\/\$\{BONDERY_INFRA_PLAUSIBLE_DOMAIN/u;
const WEBSITE_IMAGE_TAG_RE =
  /image:\s*ghcr\.io\/usebondery\/website:\$\{BONDERY_INFRA_WEBSITE_IMAGE_TAG:-production\}/u;
const WEBSITE_HTTP_ENTRYPOINT_RE = /-website-http\.entrypoints=web/u;
const WEBSITE_HTTPS_SCHEME_RE = /-website-https\.redirectscheme\.scheme=https/u;
const WEBSITE_HTTPS_PERMANENT_RE = /-website-https\.redirectscheme\.permanent=true/u;
const DOKPLOY_NETWORK_RE = /dokploy-network/u;

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const composePath = resolve(root, "docker-compose.yml");
  const text = readFileSync(composePath, "utf8");

  const errors = [];

  /** Slice a top-level service block by name (YAML indentation-aware). */
  function serviceBlock(name) {
    // `name` is the fixed service name this script passes in.
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    const start = text.search(new RegExp(`^  ${RegExp.escape(name)}:\\s*$`, "mu"));
    if (start === -1) {
      errors.push(`Missing service "${name}"`);
      return "";
    }
    const rest = text.slice(start + 1);
    const next = rest.search(SERVICE_BLOCK_NEXT_RE);
    return next === -1 ? text.slice(start) : text.slice(start, start + 1 + next);
  }

  const website = serviceBlock("website");

  if (website) {
    if (ENV_FILE_RE.test(website)) {
      errors.push("website must not use env_file");
    }
    const privateHits = [...website.matchAll(/\b(?:BONDERY_)?PRIVATE_[A-Z0-9_]+\b/gu)].map(
      (m) => m[0],
    );
    if (privateHits.length > 0) {
      errors.push(
        `website must not reference PRIVATE_* / BONDERY_PRIVATE_* vars: ${[...new Set(privateHits)].join(", ")}`,
      );
    }
    if (!website.includes("BONDERY_INFRA_WEBSITE_DOMAIN")) {
      errors.push("website must define a Traefik Host() rule using BONDERY_INFRA_WEBSITE_DOMAIN");
    }
    if (!TRAEFIK_ENABLE_RE.test(website)) {
      errors.push("website must enable Traefik (traefik.enable=true)");
    }
    if (!website.includes("BONDERY_INFRA_TRAEFIK_PREFIX")) {
      errors.push("website Traefik router names must interpolate BONDERY_INFRA_TRAEFIK_PREFIX");
    }
    if (HARDCODED_WEBSITE_ROUTER_RE.test(website)) {
      errors.push("website Traefik router names must not be hardcoded as bondery-website");
    }
    if (!WEBSITE_NETWORK_ALIAS_RE.test(website)) {
      errors.push(
        "website must publish a unique dokploy-network alias from BONDERY_INFRA_TRAEFIK_PREFIX",
      );
    }
    if (!PUBLIC_API_URL_RE.test(website)) {
      errors.push(
        "website must derive BONDERY_PUBLIC_API_URL from https:// + BONDERY_INFRA_API_DOMAIN",
      );
    }
    if (!PUBLIC_WEBAPP_URL_RE.test(website)) {
      errors.push(
        "website must derive BONDERY_PUBLIC_WEBAPP_URL from https:// + BONDERY_INFRA_WEBAPP_DOMAIN",
      );
    }
    if (!PUBLIC_WEBSITE_URL_RE.test(website)) {
      errors.push(
        "website must derive BONDERY_PUBLIC_WEBSITE_URL from https:// + BONDERY_INFRA_WEBSITE_DOMAIN",
      );
    }
    if (!PUBLIC_PLAUSIBLE_DOMAIN_RE.test(website)) {
      errors.push(
        "website must derive BONDERY_PUBLIC_PLAUSIBLE_DOMAIN from BONDERY_INFRA_WEBSITE_DOMAIN (marketing hostname, not the Plausible CE host)",
      );
    }
    if (!PUBLIC_PLAUSIBLE_HOST_RE.test(website)) {
      errors.push(
        "website must derive BONDERY_PUBLIC_PLAUSIBLE_HOST from https:// + BONDERY_INFRA_PLAUSIBLE_DOMAIN",
      );
    }
    if (!WEBSITE_HTTP_ENTRYPOINT_RE.test(website)) {
      errors.push(
        "website must route HTTP to HTTPS (traefik -website-http router on entrypoints=web)",
      );
    }
    if (!WEBSITE_HTTPS_SCHEME_RE.test(website) || !WEBSITE_HTTPS_PERMANENT_RE.test(website)) {
      errors.push("website must define a permanent redirectScheme middleware to https");
    }
    if (!WEBSITE_IMAGE_TAG_RE.test(website)) {
      errors.push(
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the message quotes a literal Compose ${VAR} placeholder.
        "website image must use ghcr.io/usebondery/website:${BONDERY_INFRA_WEBSITE_IMAGE_TAG:-production}",
      );
    }
    if (!DOKPLOY_NETWORK_RE.test(website)) {
      errors.push("website must join dokploy-network");
    }
  }

  if (errors.length > 0) {
    console.error("deploy/ops compose checks failed:\n");
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log("deploy/ops compose checks passed");
}

main();
