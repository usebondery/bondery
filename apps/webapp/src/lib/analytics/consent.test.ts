import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { saveAnalyticsConsent, savedAnalyticsConsent, syncAnalyticsConsent } from "./consent";

describe("analytics consent", () => {
  it("does not touch consent when the save fails", async () => {
    const applyConsent = mock.fn();
    await assert.rejects(
      saveAnalyticsConsent({
        applyConsent,
        isEnabled: true,
        save: () => Promise.reject(new Error("offline")),
      }),
    );
    assert.equal(applyConsent.mock.callCount(), 0);
  });

  it("applies consent after the save", async () => {
    const calls: string[] = [];
    await saveAnalyticsConsent({
      applyConsent: (isEnabled) => {
        calls.push(`apply ${isEnabled}`);
      },
      isEnabled: false,
      save: async (isEnabled) => {
        calls.push(`save ${isEnabled}`);
      },
    });
    assert.deepEqual(calls, ["save false", "apply false"]);
  });

  it("does not opt in while the settings are unknown", () => {
    const applyConsent = mock.fn();
    syncAnalyticsConsent(savedAnalyticsConsent(undefined), applyConsent);
    assert.equal(applyConsent.mock.callCount(), 0);
  });

  it("applies the saved choice, and the default when it is missing", () => {
    const applied: boolean[] = [];
    for (const settings of [
      { productAnalyticsEnabled: false },
      { productAnalyticsEnabled: true },
      {},
    ]) {
      syncAnalyticsConsent(savedAnalyticsConsent(settings), (isEnabled) => {
        applied.push(isEnabled);
      });
    }
    assert.deepEqual(applied, [false, true, true]);
  });
});
