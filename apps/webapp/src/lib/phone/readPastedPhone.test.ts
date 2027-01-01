import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readPastedPhone } from "./readPastedPhone";

describe("readPastedPhone", () => {
  it("takes the country code from an international number", () => {
    const expected = { prefix: "+44", value: "2079460018" };
    assert.deepEqual(readPastedPhone("+44 20 7946 0018", "+1"), expected);
    assert.deepEqual(readPastedPhone("0044 20 7946 0018", "+1"), expected);
  });

  it("keeps the chosen country code for a national number", () => {
    assert.deepEqual(readPastedPhone("020 7946 0018", "+44"), {
      prefix: "+44",
      value: "2079460018",
    });
  });

  it("reads the number from a WhatsApp link", () => {
    assert.deepEqual(readPastedPhone("https://wa.me/447700900123", "+1"), {
      prefix: "+44",
      value: "7700900123",
    });
  });

  it("leaves other text to the browser", () => {
    for (const text of ["", "ada", "12", "https://instagram.com/ada"]) {
      assert.equal(readPastedPhone(text, "+44"), null, text);
    }
  });
});
