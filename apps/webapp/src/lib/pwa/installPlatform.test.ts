import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasInstallButton, resolveInstallPlatform } from "./installPlatform";

describe("resolveInstallPlatform", () => {
  it("has a guide of its own for Android and for iPhone and iPad", () => {
    assert.equal(resolveInstallPlatform("android"), "android");
    assert.equal(resolveInstallPlatform("ios"), "ios");
  });

  it("treats every other system as a computer", () => {
    for (const os of ["windows", "macos", "linux", "chromeos", "undetermined"] as const) {
      assert.equal(resolveInstallPlatform(os), "desktop");
    }
  });
});

describe("hasInstallButton", () => {
  it("shows the button on Android only when the browser offers the install", () => {
    const android = { platform: "android", supportsPrompt: true } as const;
    assert.equal(hasInstallButton({ ...android, hasPrompt: true }), true);
    assert.equal(hasInstallButton({ ...android, hasPrompt: false }), false);
  });

  it("never shows the button on iPhone, because Safari has no install prompt", () => {
    assert.equal(
      hasInstallButton({ hasPrompt: false, platform: "ios", supportsPrompt: false }),
      false,
    );
  });

  it("keeps the button on a computer with Chrome, also before the prompt arrives", () => {
    const desktop = { hasPrompt: false, platform: "desktop" } as const;
    assert.equal(hasInstallButton({ ...desktop, supportsPrompt: true }), true);
    assert.equal(hasInstallButton({ ...desktop, supportsPrompt: false }), false);
  });
});
