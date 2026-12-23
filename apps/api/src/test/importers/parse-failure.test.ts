/**
 * Layer 1: how the parse route turns a failure into an API error.
 *
 * A user-fixable file problem keeps its own catalog code and its English message. Any other error
 * is unexpected: it becomes a 500 with a catalog code, the original error as the cause, and no
 * internal text in the message. An error that already has a status (a `DomainError`, or Fastify's
 * file-too-large error) reaches the global error handler unchanged.
 *
 * Imported without the auth shell, so no database and no server.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DomainError } from "../../domains/_shared/context.js";
import { ContactFileError } from "../../lib/import/contact-file-error.js";
import { GENERIC_500_MESSAGE } from "../../lib/platform/errors/codes.js";
import { toParseFailure } from "../../routes/import/vcard/parse-failure.js";

const INTERNAL_TEXT = "connect ECONNREFUSED 10.0.0.5:5432 password=hunter2";

describe("toParseFailure: a contact file error", () => {
  const CODES = [
    "import_csv_unrecognized",
    "import_file_invalid",
    "import_file_kinds_mixed",
    "import_row_limit_exceeded",
  ] as const;

  for (const code of CODES) {
    it(`maps ${code} to a 400 with the same code and message`, () => {
      const source = new ContactFileError("English text for the file problem", { code });

      const failure = toParseFailure(source);

      assert.ok(failure instanceof DomainError);
      assert.equal(failure.statusCode, 400);
      assert.equal(failure.code, code);
      assert.equal(failure.message, "English text for the file problem");
      assert.equal(failure.cause, source);
    });
  }
});

describe("toParseFailure: an unexpected error", () => {
  it("maps it to the 500 import_vcard_failed code and keeps the cause", () => {
    const source = new Error(INTERNAL_TEXT);

    const failure = toParseFailure(source);

    assert.ok(failure instanceof DomainError);
    assert.equal(failure.statusCode, 500);
    assert.equal(failure.code, "import_vcard_failed");
    assert.equal(failure.cause, source);
  });

  it("puts no internal text in the message", () => {
    const failure = toParseFailure(new Error(INTERNAL_TEXT));

    assert.ok(failure instanceof DomainError);
    assert.equal(failure.message, GENERIC_500_MESSAGE);
    assert.ok(!failure.message.includes("ECONNREFUSED"));
    assert.ok(!failure.message.includes("hunter2"));
  });

  it("maps a value that is not an Error the same way", () => {
    const failure = toParseFailure("a thrown string");

    assert.ok(failure instanceof DomainError);
    assert.equal(failure.statusCode, 500);
    assert.equal(failure.code, "import_vcard_failed");
    assert.equal(failure.cause, "a thrown string");
  });
});

describe("toParseFailure: an error that already has a status", () => {
  it("returns a DomainError unchanged", () => {
    const source = new DomainError("Not allowed", 403, "auth_required");

    assert.equal(toParseFailure(source), source);
  });

  it("returns a 500 DomainError unchanged, so it is not wrapped twice", () => {
    const source = new DomainError("Failed", 500, "internal_server_error");

    assert.equal(toParseFailure(source), source);
  });

  it("returns Fastify's file-too-large error unchanged, so the handler answers 413", () => {
    const source = Object.assign(new Error("request file too large"), {
      code: "FST_REQ_FILE_TOO_LARGE",
      statusCode: 413,
    });

    assert.equal(toParseFailure(source), source);
  });

  it("returns any other client-error status unchanged", () => {
    const source = Object.assign(new Error("the request is not multipart"), { statusCode: 406 });

    assert.equal(toParseFailure(source), source);
  });
});
