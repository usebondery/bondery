import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@bondery/db";
import { DomainError } from "../../domains/_shared/context.js";
import { resultFromCaughtSyncMutation } from "./apply-mutation.js";

describe("resultFromCaughtSyncMutation", () => {
  it("includes DomainError.code on a rejected result", () => {
    const mapped = resultFromCaughtSyncMutation(
      "11111111-1111-4111-8111-111111111111",
      new DomainError("Contact not found", 404, "contact_not_found"),
    );

    assert.ok(mapped);
    assert.equal(mapped.result.status, "rejected");
    if (mapped.result.status !== "rejected") {
      return;
    }

    assert.equal(mapped.result.code, "contact_not_found");
    assert.equal(mapped.result.error, "Contact not found");
  });

  it("returns null for a server fault, so the phone keeps the change", () => {
    assert.equal(
      resultFromCaughtSyncMutation(
        "11111111-1111-4111-8111-111111111111",
        new DomainError("Internal Server Error", 500, "contact_failed"),
      ),
      null,
    );
  });

  it("returns null for unexpected errors so the caller rethrows", () => {
    assert.equal(
      resultFromCaughtSyncMutation("11111111-1111-4111-8111-111111111111", new Error("boom")),
      null,
    );
  });

  it("returns null for a Prisma error with no meta, so the real error is not hidden", () => {
    const error = new Prisma.PrismaClientKnownRequestError("boom", {
      clientVersion: "test",
      code: "P2010",
    });
    assert.equal(resultFromCaughtSyncMutation("11111111-1111-4111-8111-111111111111", error), null);
  });
});
