import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseContentLine } from "#parse/line-parsing.js";

const REPLACEMENT_CHARACTER = "�";

describe("parseContentLine quoted-printable", () => {
  it("decodes the escaped bytes with the CHARSET parameter", () => {
    const property = parseContentLine(
      "ADR;WORK;ENCODING=QUOTED-PRINTABLE;CHARSET=windows-1250:;;=D8=ED=E8ansk=E1",
    );

    assert.equal(property.value, ";;Říčanská");
    assert.equal(property.value.includes(REPLACEMENT_CHARACTER), false);
  });

  it("decodes the escaped bytes as UTF-8 when CHARSET says UTF-8", () => {
    const property = parseContentLine("N;ENCODING=QUOTED-PRINTABLE;CHARSET=UTF-8:;=C4=8Dau");

    assert.equal(property.value, ";čau");
  });

  it("decodes the escaped bytes as UTF-8 when there is no CHARSET", () => {
    const property = parseContentLine("N;ENCODING=QUOTED-PRINTABLE:;=C4=8Dau");

    assert.equal(property.value, ";čau");
  });

  it("decodes as UTF-8 when the CHARSET label is unknown", () => {
    const property = parseContentLine(
      "N;ENCODING=QUOTED-PRINTABLE;CHARSET=x-no-such-charset:;=C4=8Dau",
    );

    assert.equal(property.value, ";čau");
  });

  it("reads a quoted CHARSET label", () => {
    const property = parseContentLine(
      'FN;ENCODING=QUOTED-PRINTABLE;CHARSET="windows-1250":=D8eho=F8',
    );

    assert.equal(property.value, "Řehoř");
  });

  it("does not decode a value with no ENCODING parameter", () => {
    const property = parseContentLine("FN;CHARSET=windows-1250:=D8eho=F8");

    assert.equal(property.value, "=D8eho=F8");
  });
});
