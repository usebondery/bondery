import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import {
  BoundaryDataError,
  parseBoundary,
  parseJson,
  readJson,
  requestSource,
} from "#boundary/index.js";

const personSchema = z.object({ email: z.email(), id: z.string() });

function caught(run: () => unknown): BoundaryDataError {
  let caughtError: unknown;
  try {
    run();
  } catch (error) {
    caughtError = error;
  }
  assert.ok(caughtError instanceof BoundaryDataError);
  return caughtError;
}

describe("parseBoundary", () => {
  it("returns the value and drops a field the schema does not know", () => {
    const value = { email: "a@b.co", id: "1", nickname: "new field from a newer server" };
    assert.deepEqual(parseBoundary(value, personSchema, "test"), { email: "a@b.co", id: "1" });
  });

  it("names the source and the path of each fault", () => {
    const error = caught(() => parseBoundary({ email: "a@b.co" }, personSchema, "GET /people"));
    assert.equal(error.source, "GET /people");
    assert.deepEqual(error.issues, ["id invalid_type"]);
  });

  it("never holds the value", () => {
    const error = caught(() =>
      parseBoundary({ email: "secret-address", id: "1" }, personSchema, "test"),
    );
    assert.ok(!JSON.stringify([error.message, error.issues, error.cause]).includes("secret"));
  });
});

describe("parseJson", () => {
  it("does not quote text that is not JSON", () => {
    const error = caught(() => parseJson("secret text", personSchema, "test"));
    assert.deepEqual(error.issues, ["(root) invalid_json"]);
    assert.ok(!error.message.includes("secret"));
    assert.equal(error.cause, undefined);
  });

  it("reports an empty body", () => {
    assert.deepEqual(caught(() => parseJson("", personSchema, "test")).issues, [
      "(root) invalid_json",
    ]);
  });
});

describe("requestSource", () => {
  it("drops the query and the record ids", () => {
    const path = "/contacts/019b76da-a800-7c5f-8f3e-3b1c2d4e5f60/tags?search=Jane";
    assert.equal(requestSource(path), "GET /contacts/:id/tags");
    assert.equal(requestSource("/me", "patch"), "PATCH /me");
  });
});

describe("readJson", () => {
  it("reads a response body", async () => {
    const response = Response.json({ email: "a@b.co", id: "1" });
    assert.deepEqual(await readJson(response, personSchema, "test"), { email: "a@b.co", id: "1" });
  });
});
