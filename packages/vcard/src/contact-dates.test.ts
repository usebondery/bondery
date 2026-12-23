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
      { date: "1604-04-23", note: null, type: "birthday" },
    ]);
  });

  it("maps a year-less --MMDD date to the sentinel year", () => {
    assert.deepEqual(datesOf("BDAY:--0423"), [
      { date: "1604-04-23", note: null, type: "birthday" },
    ]);
  });

  it("accepts a leap day without a year", () => {
    assert.deepEqual(datesOf("BDAY:--0229"), [
      { date: "1604-02-29", note: null, type: "birthday" },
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
      { date: "1604-06-15", note: null, type: "anniversary" },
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
      { date: "1604-04-23", note: null, type: "birthday" },
    ]);
  });

  it("drops an invalid date", () => {
    assert.equal(datesOf(androidEvent("20201340")), null);
  });
});

describe("extractImportantDates X-ABDATE", () => {
  it("reads the DAVx5 anniversary, with and without the parameter", () => {
    for (const parameter of ["", ";X-APPLE-OMIT-YEAR=1604"]) {
      assert.deepEqual(
        datesOf(`item1.X-ABDATE${parameter}:1604-05-17`, "item1.X-ABLabel:_$!<Anniversary>!$_"),
        [{ date: "1604-05-17", note: null, type: "anniversary" }],
      );
    }
  });

  it("keeps a real year, and matches each date with the label of its group", () => {
    assert.deepEqual(
      datesOf(
        "item2.X-ABLabel:Name day: Aunt Eva",
        "item1.X-ABDATE;TYPE=pref:2010-06-15",
        "item2.X-ABDATE:20111224",
        "item1.X-ABLabel:_$!<Anniversary>!$_",
      ),
      [
        { date: "2010-06-15", note: null, type: "anniversary" },
        { date: "2011-12-24", note: "Aunt Eva", type: "nameday" },
      ],
    );
  });

  it("keeps a custom label as the note, and reads a date with no label as other", () => {
    assert.deepEqual(
      datesOf(
        "item1.X-ABDATE:2015-03-02",
        "item1.X-ABLabel:First day\\, work",
        "X-ABDATE:2016-04-05",
      ),
      [
        { date: "2015-03-02", note: "First day, work", type: "other" },
        { date: "2016-04-05", note: null, type: "other" },
      ],
    );
  });

  it("reads a date that the card gives twice once", () => {
    assert.deepEqual(
      datesOf(
        "ANNIVERSARY:2010-06-15",
        "item1.X-ABDATE:2010-06-15",
        "item1.X-ABLabel:_$!<Anniversary>!$_",
      ),
      [{ date: "2010-06-15", note: null, type: "anniversary" }],
    );
  });

  it("drops an invalid date", () => {
    assert.equal(datesOf("item1.X-ABDATE:20201340", "item1.X-ABLabel:Trip"), null);
  });
});

describe("a date without a year, from any client (ADR 0042)", () => {
  const properties = [
    { line: (params: string, date: string) => `BDAY${params}:${date}`, type: "birthday" },
    { line: (params: string, date: string) => `ANNIVERSARY${params}:${date}`, type: "anniversary" },
  ];

  for (const { line, type } of properties) {
    for (const parameter of ["", ";X-APPLE-OMIT-YEAR=1604"]) {
      it(`reads 1604 as no year: ${type}${parameter}`, () => {
        assert.deepEqual(datesOf(line(parameter, "1604-05-17")), [
          { date: "1604-05-17", note: null, type },
        ]);
        assert.deepEqual(datesOf(line(parameter, "16040229")), [
          { date: "1604-02-29", note: null, type },
        ]);
      });
    }

    it(`reads any year the parameter names as no year: ${type}`, () => {
      assert.deepEqual(datesOf(line(";X-APPLE-OMIT-YEAR=1605", "1605-05-17")), [
        { date: "1604-05-17", note: null, type },
      ]);
    });

    it(`keeps a real year: ${type}`, () => {
      for (const date of ["1904-02-29", "1990-05-17"]) {
        assert.deepEqual(datesOf(line("", date)), [{ date, note: null, type }]);
      }
    });
  }

  it("reads a custom date with a bare 1604", () => {
    assert.deepEqual(datesOf(androidEvent("1604-02-29", 0)), [
      { date: "1604-02-29", note: null, type: "other" },
    ]);
  });
});
