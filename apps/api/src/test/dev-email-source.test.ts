import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const API_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const RENDER = `
  const { AccountDeletedEmail } = await import("@bondery/emails");
  AccountDeletedEmail({});
  process.stdout.write("rendered");
`;

describe("dev loader of the API", () => {
  it("runs the email templates from source", () => {
    const output = execFileSync(
      process.execPath,
      [
        "--conditions=@bondery/source",
        "--import",
        "./scripts/register-dev-tsx.mjs",
        "--input-type=module",
        "--eval",
        RENDER,
      ],
      { cwd: API_ROOT, encoding: "utf8" },
    );
    assert.equal(output, "rendered");
  });
});
