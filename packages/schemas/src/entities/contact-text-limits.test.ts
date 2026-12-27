import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTACT_FIELD_MAX_LENGTHS } from "#constants/index.js";
import {
  contactSchema,
  createContactApiInputSchema,
  createContactInputSchema,
  updateContactIdentitySchema,
  updateContactInputSchema,
} from "#entities/contact/index.js";
import { updateAccountInputSchema } from "#entities/settings/index.js";

const FIELDS = ["firstName", "headline", "lastName", "middleName"] as const;

describe("contact text limits", () => {
  it("allows 200 characters for a name and 500 for a headline", () => {
    const { firstName, fullName, headline, lastName, middleName } = CONTACT_FIELD_MAX_LENGTHS;
    assert.deepEqual([firstName, middleName, lastName, fullName], [200, 200, 200, 200]);
    assert.equal(headline, 500);
  });

  for (const field of FIELDS) {
    it(`refuses a ${field} above the limit on every write`, () => {
      const identity = { firstName: "Ada", headline: "", lastName: "", middleName: "" };
      const exact = "a".repeat(CONTACT_FIELD_MAX_LENGTHS[field]);
      for (const schema of [
        createContactApiInputSchema,
        updateContactIdentitySchema,
        updateContactInputSchema,
      ]) {
        assert.equal(schema.safeParse({ ...identity, [field]: exact }).success, true);
        assert.equal(schema.safeParse({ ...identity, [field]: `${exact}a` }).success, false);
      }
    });
  }

  it("refuses a full name and an account name above the limit", () => {
    const long = "a".repeat(CONTACT_FIELD_MAX_LENGTHS.fullName + 1);
    assert.equal(createContactInputSchema.safeParse({ fullName: long }).success, false);
    for (const field of ["middlename", "name", "surname"]) {
      assert.equal(updateAccountInputSchema.safeParse({ [field]: long }).success, false, field);
    }
  });

  it("still reads a stored value that is longer than the limit", () => {
    const long = "a".repeat(CONTACT_FIELD_MAX_LENGTHS.headline + 1);
    assert.equal(contactSchema.shape.headline.safeParse(long).success, true);
  });
});
