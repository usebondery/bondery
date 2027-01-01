import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emailEntrySchema, phoneEntrySchema } from "#entities/channels/schema.js";
import { channelTypeSchema, phoneTypeSchema } from "#primitives/channel/schema.js";

const id = "01970a4e-6d2b-7c31-9f4a-2b8c5d7e9f10";

describe("phone and email types", () => {
  it("accepts mobile, home, and work for phones", () => {
    for (const type of ["mobile", "home", "work"] as const) {
      const parsed = phoneEntrySchema.parse({ id, prefix: "+420", type, value: "123456789" });
      assert.equal(parsed.type, type);
      assert.equal(phoneTypeSchema.safeParse(type).success, true);
    }
  });

  it("rejects an unknown phone type", () => {
    assert.equal(
      phoneEntrySchema.safeParse({ prefix: "+420", type: "fax", value: "123456789" }).success,
      false,
    );
  });

  it("rejects mobile for emails", () => {
    assert.equal(
      emailEntrySchema.safeParse({ id, type: "mobile", value: "ada@example.com" }).success,
      false,
    );
    assert.equal(channelTypeSchema.safeParse("mobile").success, false);
  });

  it("keeps home and work for emails", () => {
    for (const type of ["home", "work"] as const) {
      assert.equal(
        emailEntrySchema.safeParse({ id, type, value: "ada@example.com" }).success,
        true,
      );
    }
  });

  it("needs an id for every entry", () => {
    assert.equal(
      phoneEntrySchema.safeParse({ prefix: "+420", type: "home", value: "123456789" }).success,
      false,
    );
    assert.equal(
      emailEntrySchema.safeParse({ id: "1", type: "home", value: "ada@example.com" }).success,
      false,
    );
  });
});
