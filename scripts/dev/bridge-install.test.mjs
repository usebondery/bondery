import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test as it } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("bridge-install.ps1", import.meta.url));

it("bridge:clean removes the data of test copies and keeps the data of the installed app", {
  skip: process.platform !== "win32",
}, () => {
  const root = mkdtempSync(path.join(tmpdir(), "bridge-clean-"));
  try {
    const names = [
      "com.usebondery.bridge",
      "com.usebondery.bridge.setuptest",
      "com.usebondery.bridgeother",
    ];
    const roots = ["Roaming", "Local"].map((name) => path.join(root, name));
    for (const folder of roots) {
      for (const name of names) {
        mkdirSync(path.join(folder, name), { recursive: true });
        writeFileSync(path.join(folder, name, "data"), name);
      }
    }
    // Only the data folders: the registry of this computer is not part of the test.
    const run = spawnSync(
      "powershell",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-CleanDataOnly"],
      { encoding: "utf8", env: { ...process.env, APPDATA: roots[0], LOCALAPPDATA: roots[1] } },
    );
    assert.equal(run.status, 0, run.stdout + run.stderr);
    for (const folder of roots) {
      assert.equal(existsSync(path.join(folder, names[0], "data")), true);
      assert.equal(existsSync(path.join(folder, names[1])), false);
      assert.equal(existsSync(path.join(folder, names[2], "data")), true);
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
