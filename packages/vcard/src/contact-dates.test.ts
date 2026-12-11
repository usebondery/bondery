import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractImportantDates } from "#contact-dates.js";
import { parseVCard } from "#parse.js";

function datesOf(...lines: string[]) {
  const text = `${["BEGIN:VCARD", "VERSION:3.0", "FN:Jan Novak", ...lines, "END:VCARD"].join("\r\n")}\r\n`;
  return extractImportantDates(parseVCard(text).card);
}

function androidEvent(date: string, typeCode = 3): string {
  return `X-ANDROID-CUSTOM:vnd.android.cursor.item/contact_event;${date};${typeCode};;;;;;;;;;;;;;`;
}

describe("extractImportantDates BDAY", () => {
  it("keeps the extended ISO form", () => {
    assert.deepEqual(datesOf("BDAY:1990-04-23"), [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });

  it("reads the basic ISO form that vCard 2.1 and 3.0 allow", () => {
    assert.deepEqual(datesOf("BDAY:19900423"), [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });

  it("maps a year-less --MM-DD date to the sentinel year", () => {
    assert.deepEqual(datesOf("BDAY:--04-23"), [
      { date: "1904-04-23", note: null, type: "birthday" },
    ]);
  });

  it("maps a year-less --MMDD date to the sentinel year", () => {
    assert.deepEqual(datesOf("BDAY:--0423"), [
      { date: "1904-04-23", note: null, type: "birthday" },
    ]);
  });

  it("accepts a leap day without a year", () => {
    assert.deepEqual(datesOf("BDAY:--0229"), [
      { date: "1904-02-29", note: null, type: "birthday" },
    ]);
  });

  it("drops the time part of a date-time value", () => {
    assert.deepEqual(datesOf("BDAY:19900423T000000Z"), [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });

  it("drops a date that is not on the calendar", () => {
    assert.equal(datesOf("BDAY:20201340"), null);
    assert.equal(datesOf("BDAY:2020-13-40"), null);
    assert.equal(datesOf("BDAY:20210230"), null);
    assert.equal(datesOf("BDAY:--1340"), null);
    assert.equal(datesOf("BDAY:--0230"), null);
  });

  it("drops a value that is not a date", () => {
    assert.equal(datesOf("BDAY:tomorrow"), null);
    assert.equal(datesOf("BDAY:1990"), null);
  });
});

describe("extractImportantDates ANNIVERSARY", () => {
  it("reads the basic and the extended form", () => {
    assert.deepEqual(datesOf("ANNIVERSARY:20100615"), [
      { date: "2010-06-15", note: null, type: "anniversary" },
    ]);
    assert.deepEqual(datesOf("ANNIVERSARY:2010-06-15"), [
      { date: "2010-06-15", note: null, type: "anniversary" },
    ]);
  });

  it("maps a year-less date to the sentinel year", () => {
    assert.deepEqual(datesOf("ANNIVERSARY:--0615"), [
      { date: "1904-06-15", note: null, type: "anniversary" },
    ]);
  });

  it("drops an invalid date and keeps a valid birthday", () => {
    assert.deepEqual(datesOf("BDAY:19900423", "ANNIVERSARY:20201340"), [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });
});

describe("extractImportantDates X-ANDROID-CUSTOM", () => {
  it("reads the extended form and the event type", () => {
    assert.deepEqual(datesOf(androidEvent("1990-04-23")), [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
    assert.deepEqual(datesOf(androidEvent("2010-06-15", 1)), [
      { date: "2010-06-15", note: null, type: "anniversary" },
    ]);
  });

  it("reads the basic form", () => {
    assert.deepEqual(datesOf(androidEvent("19900423")), [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });

  it("maps a year-less date to the sentinel year", () => {
    assert.deepEqual(datesOf(androidEvent("--0423")), [
      { date: "1904-04-23", note: null, type: "birthday" },
    ]);
  });

  it("drops an invalid date", () => {
    assert.equal(datesOf(androidEvent("20201340")), null);
  });
});
