import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getCountryCodeForTimezone } from "#phone/phone-default-country.js";
import {
  canonicalizeDialCode,
  countryToCallingCode,
  formatDialCodeForDisplay,
  normalizePhoneInput,
  normalizePhoneParts,
  phoneIdentityKey,
  resolveDefaultPhoneCountry,
  resolveTelephonePaste,
} from "#phone/phone-normalize.js";
import { parsePhoneNumber } from "#phone/phone-utils.js";

describe("normalizePhoneInput", () => {
  it("parses US national number with default US", () => {
    const result = normalizePhoneInput("123-456-7899", { defaultCountry: "US" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+1");
    assert.equal(result.value, "1234567899");
    assert.equal(result.identityKey, "11234567899");
  });

  it("parses Czech national number with default CZ", () => {
    const result = normalizePhoneInput("601 123 456", { defaultCountry: "CZ" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "601123456");
  });

  it("strips leading trunk zero for CZ national input", () => {
    const result = normalizePhoneInput("0601123456", { defaultCountry: "CZ" });
    assert.ok(!("error" in result));
    assert.equal(result.value, "601123456");
  });

  it("parses explicit international +420", () => {
    const result = normalizePhoneInput("+420 601 123 456", { defaultCountry: "US" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "601123456");
  });

  it("parses 00 international prefix", () => {
    const result = normalizePhoneInput("00420 601 123 456", { defaultCountry: "US" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "601123456");
  });

  it("does not treat US national as +1 international (Plane bug)", () => {
    const greedy = parsePhoneNumber("123-456-7899");
    assert.equal(greedy, null);

    const withDefault = parsePhoneNumber("123-456-7899", "US");
    assert.deepEqual(withDefault, { dialCode: "+1", number: "1234567899" });
  });
});

describe("resolveTelephonePaste", () => {
  it("returns null for empty paste", () => {
    assert.equal(resolveTelephonePaste(""), null);
  });

  it("parses international paste", () => {
    const parsed = resolveTelephonePaste("+420 601 123 456", { defaultCountry: "US" });
    assert.deepEqual(parsed, {
      identityKey: "420601123456",
      prefix: "+420",
      value: "601123456",
    });
  });
});

describe("normalizePhoneParts", () => {
  it("uses selected prefix for national digits", () => {
    const result = normalizePhoneParts("+420", "601123456", { defaultCountry: "US" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "601123456");
  });

  it("reinterprets pasted E.164 digits when prefix is wrong (+1)", () => {
    const result = normalizePhoneParts("+1", "420601123456", { defaultCountry: "US" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "601123456");
  });
});

/** Digits that fit no national format. A person typing by hand may mean a number with no `+`. */
const JUNK_NUMBERS = ["777777", "22", "777777777777777"];

describe("normalizePhoneParts with allowBareInternational: false (file import)", () => {
  const importOptions = { allowBareInternational: false, defaultCountry: "CZ" };

  it("rejects bare digits that fit no national format", () => {
    for (const junk of JUNK_NUMBERS) {
      const result = normalizePhoneParts("", junk, importOptions);
      assert.deepEqual(result, { error: "invalid" }, junk);
    }
  });

  it("accepts a national number of the default country", () => {
    const result = normalizePhoneParts("", "777777777", importOptions);
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "777777777");
  });

  it("accepts a national number with a trunk zero", () => {
    const result = normalizePhoneParts("", "0777777777", importOptions);
    assert.ok(!("error" in result));
    assert.equal(result.value, "777777777");
  });

  it("accepts an explicit + or 00", () => {
    for (const written of ["+420 777 777 777", "00420777777777"]) {
      const result = normalizePhoneParts("", written, importOptions);
      assert.ok(!("error" in result), written);
      assert.equal(result.prefix, "+420", written);
      assert.equal(result.value, "777777777", written);
    }
  });

  it("accepts bare digits that start with the default country's calling code", () => {
    const result = normalizePhoneParts("", "420777777777", importOptions);
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
    assert.equal(result.value, "777777777");
    assert.equal(result.identityKey, "420777777777");
  });

  it("does not guess the calling code of another country from bare digits", () => {
    // `+44 7700900123` typed without the `+`: the default country is CZ, so it stays unknown.
    assert.deepEqual(normalizePhoneParts("", "447700900123", importOptions), { error: "invalid" });
  });

  it("rejects a bare number when there is no default country", () => {
    for (const written of ["777777777", "420777777777"]) {
      const result = normalizePhoneParts("", written, {
        allowBareInternational: false,
        defaultCountry: null,
      });
      assert.deepEqual(result, { error: "missing_default_country" }, written);
    }
  });

  it("still accepts an explicit + when there is no default country", () => {
    const result = normalizePhoneParts("", "+420777777777", {
      allowBareInternational: false,
      defaultCountry: null,
    });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+420");
  });

  it("rejects junk digits behind an explicit prefix the same way", () => {
    assert.deepEqual(normalizePhoneParts("+420", "777777", { allowBareInternational: false }), {
      error: "invalid",
    });
  });
});

describe("normalizePhoneParts keeps the hand-typed behavior by default", () => {
  it("reads junk digits as an international number, as before", () => {
    const result = normalizePhoneParts("", "777777", { defaultCountry: "CZ" });
    assert.ok(!("error" in result));
    assert.equal(result.prefix, "+7");
    assert.equal(result.value, "77777");
  });

  it("gives the same answer when allowBareInternational is true and when it is unset", () => {
    for (const junk of [...JUNK_NUMBERS, "420777777777", "777777777", "447700900123"]) {
      assert.deepEqual(
        normalizePhoneParts("", junk, { allowBareInternational: true, defaultCountry: "CZ" }),
        normalizePhoneParts("", junk, { defaultCountry: "CZ" }),
        junk,
      );
    }
  });
});

describe("phone helpers", () => {
  it("countryToCallingCode maps ISO to dial code", () => {
    assert.equal(countryToCallingCode("cz"), "+420");
    assert.equal(countryToCallingCode("US"), "+1");
  });

  it("phoneIdentityKey is digits-only E.164", () => {
    assert.equal(phoneIdentityKey("+1", "234-567-8999"), "12345678999");
  });

  it("resolveDefaultPhoneCountry prefers explicit setting", () => {
    assert.equal(
      resolveDefaultPhoneCountry({ defaultPhoneCountry: "CZ", timezone: "America/New_York" }),
      "CZ",
    );
  });

  it("getCountryCodeForTimezone returns null for UTC", () => {
    assert.equal(getCountryCodeForTimezone("UTC"), null);
    assert.equal(getCountryCodeForTimezone("Europe/Prague"), "CZ");
  });

  it("canonicalizeDialCode normalizes hyphenated NANP codes", () => {
    assert.equal(canonicalizeDialCode("+1-268"), "+1268");
    assert.equal(formatDialCodeForDisplay("+1-268"), "+1 268");
  });
});
