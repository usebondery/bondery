import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emailImageFailures } from "./check-email-images.mjs";

const LEFT_LIST_RE = /welcome\.png left .* Restore it/u;
const MISSING_RE = /welcome\.png is missing/u;
const CHANGED_RE = /welcome\.png changed.*--replace welcome\.png/u;
const UNLISTED_RE = /welcome-2\.png is not in/u;

const sent = { "logotype.png": "a", "welcome.png": "b" };

describe("emailImageFailures", () => {
  it("accepts the same images, a new name and a new folder", () => {
    const next = { ...sent, "v2/welcome.png": "d", "welcome-2.png": "c" };
    assert.deepEqual(emailImageFailures({ base: sent, files: sent, list: sent }), []);
    assert.deepEqual(emailImageFailures({ base: sent, files: next, list: next }), []);
  });

  it("accepts a replacement that the list records", () => {
    const next = { ...sent, "logotype.png": "c" };
    assert.deepEqual(emailImageFailures({ base: sent, files: next, list: next }), []);
  });

  it("rejects a changed file that the list does not record", () => {
    const files = { ...sent, "welcome.png": "c" };
    const failures = emailImageFailures({ base: sent, files, list: sent });
    assert.equal(failures.length, 1);
    assert.match(failures[0], CHANGED_RE);
  });

  it("rejects a deleted file, also when its entry goes with it", () => {
    const rest = { "logotype.png": "a" };
    const [missing] = emailImageFailures({ base: sent, files: rest, list: sent });
    assert.match(missing, MISSING_RE);
    const [left] = emailImageFailures({ base: sent, files: rest, list: rest });
    assert.match(left, LEFT_LIST_RE);
  });

  it("rejects a file that is not in the list", () => {
    const files = { ...sent, "welcome-2.png": "c" };
    const [failure] = emailImageFailures({ base: sent, files, list: sent });
    assert.match(failure, UNLISTED_RE);
  });
});
