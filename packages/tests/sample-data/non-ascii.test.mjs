import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { carryNonAscii } from "./non-ascii.mjs";

const NON_ASCII = /[\u0080-￿]/u;

describe("carryNonAscii", () => {
  it("puts each source letter on the first matching base letter", () => {
    assert.equal(carryNonAscii("Elena Parker", "Řehák"), "Elená Pařker");
  });

  it("gives the letter the case of the letter it replaces", () => {
    // The source `ř` is lowercase and replaces the capital `R`, so it becomes `Ř`. The source `á`
    // has no `a` in this name and the name already has a non-ASCII letter, so it is dropped.
    assert.equal(carryNonAscii("Ginni Rometty", "řehák"), "Ginni Řometty");
  });

  it("keeps a non-ASCII letter when the name has no matching base letter", () => {
    // `Theo Lin` has no `r` for `Ř` to land on, so the letter takes the first ASCII letter.
    const out = carryNonAscii("Theo Lin", "Ř");
    assert.match(out, NON_ASCII);
    assert.equal(out.length, "Theo Lin".length);
  });

  it("changes nothing for an ASCII source", () => {
    assert.equal(carryNonAscii("Elena Parker", "Plain Name"), "Elena Parker");
  });

  it("keeps a name with no letters unchanged", () => {
    assert.equal(carryNonAscii("", "Ř"), "");
  });
});
