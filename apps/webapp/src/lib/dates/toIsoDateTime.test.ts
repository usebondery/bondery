import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { datePickerValueToIsoDateTime } from "./toIsoDateTime.js";

describe("datePickerValueToIsoDateTime", () => {
  it("stores local midnight of the picked day", () => {
    const iso = datePickerValueToIsoDateTime(new Date(2026, 4, 4, 18, 45));
    assert.ok(iso);
    const roundTrip = new Date(iso);
    assert.equal(roundTrip.getFullYear(), 2026);
    assert.equal(roundTrip.getMonth(), 4);
    assert.equal(roundTrip.getDate(), 4);
    assert.equal(roundTrip.getHours(), 0);
  });

  it("reads a YYYY-MM-DD string as that local day", () => {
    const iso = datePickerValueToIsoDateTime("2026-05-04");
    assert.ok(iso);
    const roundTrip = new Date(iso);
    assert.equal(roundTrip.getDate(), 4);
    assert.equal(roundTrip.getMonth(), 4);
  });

  it("returns null when the picker is cleared", () => {
    assert.equal(datePickerValueToIsoDateTime(null), null);
  });
});
