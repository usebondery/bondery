import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertDistinctFirstPartyOAuthClientIds } from "@bondery/helpers/env/oauth-client-ids";
import { isRc, parseCalver, toChromeVersion, toNpm } from "@bondery/helpers/version/calver";
import { DEV_PORTS, DEV_URLS } from "@bondery/schemas/constants";
import { defineConfig } from "wxt";
import { CWS_EXTENSION_PUBLIC_KEY } from "./cws-public-key";
import { loopbackHostPermissionPatterns } from "./src/lib/auth/oauth-urls";

const LOOPBACK_HOST_RE = /localhost|127\.0\.0\.1/iu;
const require = createRequire(import.meta.url);
const { version } = require("./package.json") as { version: string };
const parsedVersion = parseCalver(version);
const chromeVersion = toChromeVersion(parsedVersion);
const versionName = isRc(parsedVersion) ? toNpm(parsedVersion) : undefined;
const extensionRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(extensionRoot, "../..");
const extensionDevOrigin = `http://127.0.0.1:${DEV_PORTS.EXTENSION}`;
// Isolated linker + global virtual store: pin React to this app so Vite can
// resolve peers of @mantine/* when they load from the store link path.
const reactAlias = {
  react: path.join(extensionRoot, "node_modules/react"),
  "react-dom": path.join(extensionRoot, "node_modules/react-dom"),
};
const isCi = process.env["GITHUB_ACTIONS"] === "true" || process.env["CI"] === "true";
const resolveExtensionFlavor = () => {
  if (process.env["BONDERY_EXTENSION_FLAVOR"] === "production") {
    return "production";
  }
  if (process.env["BONDERY_EXTENSION_FLAVOR"] === "staging") {
    return "staging";
  }
  return "local";
};
const extensionFlavor = resolveExtensionFlavor();
const includeManifestKey = extensionFlavor !== "production";

// Helper to extract origin from URL for host permissions
const getOrigin = (url: string) => {
  try {
    const urlObj = new URL(url);
    return `${urlObj.origin}/*`;
  } catch {
    return url;
  }
};

export default defineConfig({
  // Target Chromium browsers
  browser: "chrome",

  // Bind HMR to 127.0.0.1. Chrome MV3 unpacked CSP allows that host only;
  // `localhost` can resolve to ::1 and then Chrome drops the extra script-src.
  dev: {
    server: {
      host: "127.0.0.1",
      origin: extensionDevOrigin,
      port: DEV_PORTS.EXTENSION,
    },
  },
  entrypointsDir: "entrypoints",

  // Fail production builds that would inline empty BONDERY_PUBLIC_* (WXT bake time).
  hooks: {
    "build:before": (wxt) => {
      const requiredEnvVars = [
        "BONDERY_PUBLIC_API_URL",
        "BONDERY_PUBLIC_OAUTH_CLIENT_ID",
        "BONDERY_PUBLIC_WEBAPP_URL",
      ] as const;
      const missing = requiredEnvVars.filter((key) => !process.env[key]?.trim());

      assertDistinctFirstPartyOAuthClientIds(
        process.env["BONDERY_PUBLIC_OAUTH_CLIENT_ID"],
        process.env["BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID"],
      );

      if (missing.length > 0) {
        const message = `[wxt] Missing required environment variables: ${missing.join(", ")}`;
        if (wxt.config.mode === "production") {
          throw new Error(message);
        }
        console.warn(message);
        return;
      }

      if (wxt.config.mode === "production" && isCi) {
        const bakedUrls = [
          process.env["BONDERY_PUBLIC_API_URL"],
          process.env["BONDERY_PUBLIC_WEBAPP_URL"],
        ];
        if (bakedUrls.some((url) => url && LOOPBACK_HOST_RE.test(url))) {
          throw new Error(
            "[wxt] Production CI build cannot bake localhost BONDERY_PUBLIC_API_URL or BONDERY_PUBLIC_WEBAPP_URL",
          );
        }
      }
    },
  },

  // Disable auto-imports for explicit control during migration
  imports: false,

  // Dynamic manifest configuration using environment variables
  manifest: ({ mode }) => {
    const isDev = mode === "development";

    const webappUrl = process.env["BONDERY_PUBLIC_WEBAPP_URL"] || DEV_URLS.webapp;
    const apiUrl = process.env["BONDERY_PUBLIC_API_URL"] || DEV_URLS.api;
    const webappOrigin = getOrigin(webappUrl);
    const apiOrigin = getOrigin(apiUrl);

    // Loopback aliases so token fetch to 127.0.0.1 is privileged when env is
    // localhost (and vice versa).
    const hostPermissions = [
      ...new Set([
        "https://www.instagram.com/*",
        "https://instagram.com/*",
        "https://www.linkedin.com/*",
        "https://linkedin.com/*",
        "https://*.linkedin.com/*",
        ...loopbackHostPermissionPatterns(webappUrl),
        ...(apiOrigin !== webappOrigin ? loopbackHostPermissionPatterns(apiUrl) : []),
      ]),
    ];

    return {
      // Action button configuration
      action: {
        default_icon: {
          16: "icons/icon16.png",
          48: "icons/icon48.png",
          128: "icons/icon128.png",
        },
        default_title: "Bondery",
      },
      // Unpacked MV3 only allows localhost / 127.0.0.1 in script-src. Use the
      // exact Vite origin — `http://127.0.0.1:*` is dropped and Chrome falls
      // back to `script-src 'self'`, which blocks HMR in the popup.
      ...(isDev
        ? {
            content_security_policy: {
              extension_pages: `script-src 'self' 'wasm-unsafe-eval' ${extensionDevOrigin}; object-src 'self';`,
            },
          }
        : {}),
      description: "Import contacts from social media directly to Bondery Webapp",
      host_permissions: hostPermissions,

      // Icons (matched from public/ directory)
      icons: {
        16: "icons/icon16.png",
        48: "icons/icon48.png",
        128: "icons/icon128.png",
      },
      // Local unpacked ID = Chrome Web Store ID so OAuth redirect_uri matches
      // BONDERY_INFRA_CHROME_EXTENSION_ID. Staging/RC zips keep the key; CWS omits it.
      ...(includeManifestKey ? { key: CWS_EXTENSION_PUBLIC_KEY } : {}),
      // First Chrome with `Array.prototype.at` (92), `Object.hasOwn` and `Error` `cause` (93).
      minimum_chrome_version: "93",
      name: "Bondery Extension",

      permissions: ["storage", "identity", "alarms"],
      version: chromeVersion,
      ...(versionName ? { version_name: versionName } : {}),

      // Web accessible resources for the MAIN world script injection
      web_accessible_resources: [
        {
          matches: ["https://www.instagram.com/*", "https://instagram.com/*"],
          resources: ["instagram-interceptor.js"],
        },
      ],
    };
  },

  // React module for JSX/TSX support
  modules: ["@wxt-dev/module-react"],
  outDir: "dist",
  publicDir: "public",
  srcDir: "src",

  // Configure Vite
  vite: ({ mode }) => ({
    build:
      mode === "development"
        ? {
            minify: "oxc",
            sourcemap: false,
          }
        : {},
    css: {
      postcss: {},
    },
    // Note: do NOT override process.env["NODE_ENV"] in development mode builds.
    // Forcing "production" here causes a mismatch: Vite's React plugin still
    // emits jsxDEV() calls (dev JSX transform), but React's production bundle
    // doesn't export jsxDEV — resulting in a runtime crash in the popup.
    define: {},
    // Expose BONDERY_PUBLIC_* to import.meta.env; keep WXT_ for framework (e.g. WXT_DEBUG)
    envPrefix: ["BONDERY_PUBLIC_", "BONDERY_EXTENSION_", "WXT_"],
    resolve: {
      alias: {
        ...reactAlias,
        "@bondery/translations": path.join(repoRoot, "packages/translations/src"),
      },
      // Dev reads workspace packages from `src`: no package build or watch
      // (docs/adr/0039-workspace-packages-source-in-dev.mdx). Vite's default
      // conditions stay; a production build resolves `default`, which is `dist`.
      ...(mode === "development"
        ? { conditions: ["@bondery/source", "module", "browser", "development|production"] }
        : {}),
    },
    // Enable polling-based file watching on Windows where native FS events are unreliable
    server:
      mode === "development"
        ? {
            host: "127.0.0.1",
            origin: extensionDevOrigin,
            watch: {
              interval: 300,
              usePolling: true,
            },
          }
        : {},
  }),

  // Disable automatic browser startup in `wxt` dev
  webExt: {
    disabled: true,
  },
});
