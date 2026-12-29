import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { describe, it } from "node:test";

const MODULE_URL = new URL("./run-or-exit.ts", import.meta.url).href;
const KILL_AFTER_MS = 20_000;

/** Runs `body` in its own process, because the function under test ends the process. */
function runScript(body: string): Promise<{ code: number | null; output: string }> {
  const script = `import { runBootOrExit } from ${JSON.stringify(MODULE_URL)};\n${body}`;
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "--eval", script],
      { timeout: KILL_AFTER_MS },
    );
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      output += String(chunk);
    });
    child.on("error", reject);
    // `code` is null when the timeout killed the process.
    child.on("close", (code) => resolve({ code, output }));
  });
}

/** An open server, like a database pool, keeps a process alive after an error. */
const OPEN_SERVER = `
  const { createServer } = await import("node:net");
  createServer().listen(0, "127.0.0.1");
`;

describe("runBootOrExit", () => {
  it("ends the process with code 1 although a server is still open", async () => {
    const { code, output } = await runScript(`${OPEN_SERVER}
      await runBootOrExit(() => { throw new Error("port is busy"); });
      console.log("still running");
    `);

    assert.equal(code, 1);
    assert.ok(output.includes("port is busy"), output);
    assert.equal(output.includes("still running"), false);
  });

  it("runs the cleanup before it ends the process", async () => {
    const { code, output } = await runScript(`${OPEN_SERVER}
      await runBootOrExit(async () => { throw new Error("boot failed"); }, {
        cleanup: async () => console.log("logs sent"),
      });
    `);

    assert.equal(code, 1);
    assert.ok(output.includes("logs sent"), output);
  });

  it("does not wait for a cleanup that never finishes", async () => {
    const { code } = await runScript(`
      await runBootOrExit(async () => { throw new Error("boot failed"); }, {
        cleanup: () => new Promise(() => {}),
        cleanupTimeoutMs: 50,
      });
    `);

    assert.equal(code, 1);
  });

  it("reports a cleanup that fails and still ends with code 1", async () => {
    const { code, output } = await runScript(`
      await runBootOrExit(async () => { throw new Error("boot failed"); }, {
        cleanup: async () => { throw new Error("flush failed"); },
      });
    `);

    assert.equal(code, 1);
    assert.ok(output.includes("flush failed"), output);
  });

  it("leaves a process alone when the boot succeeds", async () => {
    const { code, output } = await runScript(`
      await runBootOrExit(async () => {}, { cleanup: async () => console.log("cleanup") });
      console.log("running");
    `);

    assert.equal(code, 0);
    assert.ok(output.includes("running"), output);
    assert.equal(output.includes("cleanup"), false);
  });
});
