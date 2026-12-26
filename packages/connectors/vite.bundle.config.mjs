/**
 * Library build of the LinkedIn connector. One IIFE, injected into the LinkedIn webview.
 * The first statement of the file is the origin guard.
 */

import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig } from "vite";

const root = import.meta.dirname;
const src = join(root, "src");
const JS_SUFFIX_RE = /\.js$/u;
const FORBIDDEN_MODULE_RE =
  /\/react\/|\/react-dom\/|node_modules\/react\/|@mantine\/|chrome-extension|\/wxt\//u;

function hashFile(id) {
  if (!id.startsWith("#")) {
    return null;
  }
  const rel = id.slice(1).replace(JS_SUFFIX_RE, "");
  const candidates = [join(src, `${rel}.ts`), join(src, `${rel}.tsx`), join(src, rel, "index.ts")];
  return candidates.find((file) => existsSync(file)) ?? null;
}

function hashImports() {
  return {
    enforce: "pre",
    name: "hash-imports",
    resolveId(id) {
      return hashFile(id.split("?")[0] ?? id);
    },
  };
}

function originGuard() {
  return {
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== "chunk" || !item.fileName.endsWith("linkedin.iife.js")) {
          continue;
        }
        item.code = `if(location.origin!=="https://www.linkedin.com"){}\nelse{\n${item.code}\n}\n`;
        const bytes = Buffer.byteLength(item.code);
        // biome-ignore lint/suspicious/noConsole: the bundle build reports the emitted file size
        console.log(`dist/linkedin.iife.js ${bytes} bytes (${(bytes / 1024).toFixed(1)} KB)`);
      }
    },
    name: "origin-guard",
  };
}

class ForbidForeignModules {
  name = "forbid-foreign-modules";

  generateBundle() {
    const hits = [...this.getModuleIds()].filter((id) => FORBIDDEN_MODULE_RE.test(id));
    if (hits.length > 0) {
      this.error(`The LinkedIn bundle includes a forbidden module:\n${hits.join("\n")}`);
    }
  }
}

function forbidForeignModules() {
  return new ForbidForeignModules();
}

export default defineConfig({
  build: {
    // dist already holds the tsc emit. Emptying it deletes that output.
    emptyOutDir: false,
    lib: {
      entry: resolve(src, "linkedin/bundle/entry.ts"),
      fileName: () => "linkedin.iife.js",
      formats: ["iife"],
      name: "BonderyLinkedInBundle",
    },
    minify: "esbuild",
    outDir: "dist",
    sourcemap: false,
  },
  esbuild: {
    legalComments: "none",
  },
  plugins: [hashImports(), originGuard(), forbidForeignModules()],
});
