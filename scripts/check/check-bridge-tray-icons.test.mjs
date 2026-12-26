import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { trayIconDrift } from "./check-bridge-tray-icons.mjs";

describe("trayIconDrift", () => {
  it("stays silent when the generated files match", () => {
    const files = new Map([
      ["apps/bridge/src-tauri/icons/tray/none-64.png", Buffer.from("png-a")],
      ["apps/bridge/src-tauri/icons/tray/syncing-64.png", Buffer.from("png-b")],
    ]);
    assert.deepEqual(trayIconDrift(files, new Map(files)), []);
  });

  it("fires when one file differs by a byte", () => {
    const before = new Map([
      ["apps/bridge/src-tauri/icons/tray/none-64.png", Buffer.from("png-a")],
    ]);
    const after = new Map([["apps/bridge/src-tauri/icons/tray/none-64.png", Buffer.from("png-b")]]);
    assert.deepEqual(trayIconDrift(before, after), [
      "apps/bridge/src-tauri/icons/tray/none-64.png",
    ]);
  });

  it("fires when a tray PNG is missing or extra", () => {
    const before = new Map([
      ["apps/bridge/src-tauri/icons/tray/none-64.png", Buffer.from("png-a")],
    ]);
    const after = new Map([
      ["apps/bridge/src-tauri/icons/tray/none-64.png", Buffer.from("png-a")],
      ["apps/bridge/src-tauri/icons/tray/extra-64.png", Buffer.from("png-x")],
    ]);
    assert.deepEqual(trayIconDrift(before, after), [
      "apps/bridge/src-tauri/icons/tray/extra-64.png",
    ]);
    assert.deepEqual(trayIconDrift(after, before), [
      "apps/bridge/src-tauri/icons/tray/extra-64.png",
    ]);
  });
});
