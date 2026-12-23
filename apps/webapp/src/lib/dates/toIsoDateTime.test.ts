import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { datePickerValueToIsoDateTime, isoDateTimeToDatePickerValue } from "./toIsoDateTime.js";

describe("datePickerValueToIsoDateTime", () => {
  it("stores the start of the picked day in the user's time zone", () => {
    assert.equal(
      datePickerValueToIsoDateTime("2026-05-04", "Europe/Prague"),
      "2026-05-03T22:00:00.000Z",
    );
    assert.equal(
      datePickerValueToIsoDateTime(new Date(2026, 4, 4, 18, 45), "Europe/Prague"),
      "2026-05-03T22:00:00.000Z",
    );
  });

  it("returns null when the picker is cleared", () => {
    assert.equal(datePickerValueToIsoDateTime(null, "UTC"), null);
  });
});

describe("isoDateTimeToDatePickerValue", () => {
  for (const timeZone of ["Europe/Prague", "UTC", "America/New_York", "Pacific/Kiritimati"]) {
    it(`shows the picked day again in ${timeZone}`, () => {
      const stored = datePickerValueToIsoDateTime("2026-12-22", timeZone);
      assert.equal(isoDateTimeToDatePickerValue(stored, timeZone), "2026-12-22");
    });
  }

  it("shows the user's day for a logged interaction", () => {
    assert.equal(
      isoDateTimeToDatePickerValue("2026-12-22T02:00:00.000Z", "America/New_York"),
      "2026-12-21",
    );
  });

  it("is empty without a valid date", () => {
    assert.equal(isoDateTimeToDatePickerValue(null, "UTC"), null);
    assert.equal(isoDateTimeToDatePickerValue(undefined, "UTC"), null);
    assert.equal(isoDateTimeToDatePickerValue("not-a-date", "UTC"), null);
  });
});
