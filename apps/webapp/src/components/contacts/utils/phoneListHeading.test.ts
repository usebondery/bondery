import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SortOrder } from "@/lib/contacts/table-types";
import { phoneListHeading } from "./phoneListHeading.js";

const PERSON = {
  createdAt: "2025-03-04T10:00:00.000Z",
  firstName: "Ada",
  lastInteraction: "2026-12-28T10:00:00.000Z",
  lastName: "Lovelace",
};

function heading(sort: SortOrder, person: Partial<typeof PERSON> | object = {}, locale = "en") {
  const field = (options: Intl.DateTimeFormatOptions) => (date: Date) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(date);
  return phoneListHeading(
    { ...PERSON, ...person },
    {
      formatMonth: field({ month: "long" }),
      formatYear: field({ year: "numeric" }),
      locale,
      neverLabel: "Never",
      now: new Date("2026-12-31T12:00:00.000Z"),
      sort,
    },
  );
}

describe("phoneListHeading", () => {
  it("follows the sorted name", () => {
    assert.equal(heading("nameAsc"), "A");
    assert.equal(heading("nameDesc"), "A");
    assert.equal(heading("surnameAsc"), "L");
  });

  it("files an accented or lowercase name under the plain letter", () => {
    assert.equal(heading("nameAsc", { firstName: "Álvaro" }), "A");
    assert.equal(heading("nameAsc", { firstName: "ada" }), "A");
    assert.equal(heading("nameAsc", { firstName: "Žofie" }), "Z");
    assert.equal(heading("nameAsc", { firstName: "ßen" }), "S");
  });

  it("keeps the letters of other alphabets", () => {
    assert.equal(heading("nameAsc", { firstName: "Иван" }), "И");
    assert.equal(heading("nameAsc", { firstName: "Ωmega" }), "Ω");
  });

  it("puts a name without a letter under #", () => {
    assert.equal(heading("nameAsc", { firstName: "李小龍" }), "#");
    assert.equal(heading("nameAsc", { firstName: "🦊" }), "#");
    assert.equal(heading("nameAsc", { firstName: "42" }), "#");
    assert.equal(heading("surnameAsc", { lastName: null }), "#");
  });

  it("shows the month this year, the year before that, and Never", () => {
    assert.equal(heading("interactionDesc"), "December");
    assert.equal(heading("interactionAsc", { lastInteraction: "2026-01-02T00:00:00Z" }), "January");
    assert.equal(heading("interactionDesc", { lastInteraction: "2025-12-30T00:00:00Z" }), "2025");
    assert.equal(heading("interactionDesc", { lastInteraction: null }), "Never");
    assert.equal(heading("createdAtDesc"), "2025");
  });

  it("starts the month with a capital letter in a locale that writes it small", () => {
    assert.equal(heading("interactionDesc", {}, "cs"), "Prosinec");
  });
});
