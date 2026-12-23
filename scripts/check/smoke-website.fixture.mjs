import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/**
 * A small fake website and a runner for `smoke-website.mjs`, shared by its test files.
 */

const run = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("./smoke-website.mjs", import.meta.url));
const SITEMAP_ORIGIN = "https://www.example-smoke.test";
const PREVIEW_PATH = "/preview.webp";
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const LOSSLESS_HEADER_BYTES = 30;
const FOURTEEN_BIT_RANGE = 2 ** 14;

/**
 * A WebP header (lossless, `VP8L`) with the given canvas size. The smoke script reads only the
 * header, so the rest of the file is zeros.
 *
 * @param {number} width
 * @param {number} height
 */
function webp(width, height) {
  const bytes = Buffer.alloc(LOSSLESS_HEADER_BYTES);
  bytes.write("RIFF", 0, "latin1");
  bytes.write("WEBPVP8L", 8, "latin1");
  bytes[20] = 0x2f;
  bytes.writeUInt32LE(width - 1 + (height - 1) * FOURTEEN_BIT_RANGE, 21);
  return bytes;
}

/**
 * A page that names `image` as its social preview, with every tag the check wants.
 *
 * @param {string} extraHead Markup added to the head.
 * @param {string} image Absolute URL of the preview image.
 */
function htmlWithSocialTags(extraHead = "", image = `${SITEMAP_ORIGIN}${PREVIEW_PATH}`) {
  return `<html><head><meta property="og:image" content="${image}"/><meta name="twitter:card" content="summary_large_image"/>${extraHead}</head></html>`;
}

/**
 * Start listening on a free local port and resolve with the port.
 *
 * @param {import("node:http").Server} server
 * @returns {Promise<number>}
 */
async function listen(server) {
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  return /** @type {import("node:net").AddressInfo} */ (server.address()).port;
}

/** @param {import("node:http").Server} server */
async function close(server) {
  await new Promise((resolve) => {
    server.close(resolve);
  });
}

/**
 * Start a server that serves a small website. `overrides` replaces the answer for a path.
 * Counts requests per path so a test can check which URLs the script fetched.
 *
 * @param {Record<string, { status: number, type: string, body: string, headers?: Record<string, string> }>} overrides
 */
async function startSite(overrides = {}) {
  /** @type {Map<string, number>} */
  const hits = new Map();
  const sitemap = [
    "/",
    "/docs",
    "/docs/a",
    "/docs/folder",
    ...Object.keys(overrides).filter(
      (path) => !path.endsWith(".md") && !path.endsWith(".webp") && path !== "/opengraph-image",
    ),
  ]
    .map((path) => `<url><loc>${SITEMAP_ORIGIN}${path}</loc></url>`)
    .join("");
  const routes = {
    "/": { body: htmlWithSocialTags(), status: 200, type: "text/html" },
    "/bimi.svg": { body: "<svg/>", status: 200, type: "image/svg+xml" },
    "/docs": { body: htmlWithSocialTags(), status: 200, type: "text/html" },
    "/docs.md": { body: "# Docs", status: 200, type: "text/markdown; charset=utf-8" },
    "/docs/a": { body: htmlWithSocialTags(), status: 200, type: "text/html" },
    "/docs/a.md": { body: "# A", status: 200, type: "text/markdown; charset=utf-8" },
    "/docs/folder": { body: htmlWithSocialTags(), status: 200, type: "text/html" },
    "/llms.txt": {
      body: `- [Welcome](${SITEMAP_ORIGIN}/docs)\n- [A](${SITEMAP_ORIGIN}/docs/a)\n- Folder: no page`,
      status: 200,
      type: "text/plain",
    },
    "/opengraph-image": { body: webp(OG_WIDTH, OG_HEIGHT), status: 200, type: "image/webp" },
    [PREVIEW_PATH]: { body: webp(OG_WIDTH, OG_HEIGHT), status: 200, type: "image/webp" },
    "/robots.txt": { body: "User-Agent: *", status: 200, type: "text/plain" },
    "/sitemap.xml": {
      body: `<urlset>${sitemap}</urlset>`,
      status: 200,
      type: "application/xml",
    },
    ...overrides,
  };
  const server = createServer((request, response) => {
    const path = request.url ?? "/";
    hits.set(path, (hits.get(path) ?? 0) + 1);
    const route = routes[path] ?? {
      body: "<html>Not found</html>",
      status: 404,
      type: "text/html",
    };
    response.writeHead(route.status, { "Content-Type": route.type, ...route.headers });
    response.end(route.body);
  });
  const port = await listen(server);
  return {
    close: () => close(server),
    hits,
    url: `http://127.0.0.1:${port}`,
  };
}

/**
 * Run the script with `args`. Resolves with the exit code and the combined output.
 *
 * @param {string[]} args
 */
async function runScript(args) {
  try {
    const { stderr, stdout } = await run(process.execPath, [SCRIPT, ...args]);
    return { code: 0, output: `${stdout}${stderr}` };
  } catch (error) {
    const failed = /** @type {{ code: number, stderr: string, stdout: string }} */ (error);
    return { code: failed.code, output: `${failed.stdout}${failed.stderr}` };
  }
}

/** @param {string} base */
function smoke(base) {
  return runScript(["--base", base, "--timeout-ms", "5000"]);
}

export {
  close,
  htmlWithSocialTags,
  listen,
  OG_HEIGHT,
  OG_WIDTH,
  PREVIEW_PATH,
  runScript,
  SITEMAP_ORIGIN,
  smoke,
  startSite,
  webp,
};
