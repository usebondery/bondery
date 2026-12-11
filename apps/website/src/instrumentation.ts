export async function register() {
  // Keep the `NEXT_RUNTIME` check inline, on the global `process`, as the Next docs show. Next
  // replaces it at build time, so the Edge instrumentation bundle drops the Node-only import
  // below. Behind a wrapper function, or with `import process from "node:process"`, the Edge
  // build analyses `node:fs` and `process.exitCode` and warns.
  if (process.env["NEXT_RUNTIME"] === "nodejs") {
    const { validateWebsiteStartup } = await import("@/lib/platform/validateWebsiteStartup.node");
    validateWebsiteStartup();
  }
}
