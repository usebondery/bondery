/**
 * LinkedIn import and enrich write replicated rows into one sync batch.
 *
 * LinkedIn child tables stay out of the batch. They are not in `SYNC_TABLES`.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { enrichContact } from "../../domains/contacts/enrichment/enrich.js";
import { commitLinkedInImport } from "../../domains/import/linkedin.js";
import { parseLinkedInCsvUpload } from "../../routes/import/linkedin/parser.js";
import { createImportCtx, createImportDb } from "./memory-db.js";

const USER_ID = "0192f2a0-0000-7000-8000-00000000u001";
const PERSON_ID = "0192f2a0-0000-7000-8000-00000000e001";

const LINKEDIN_CHILD_TABLES = [
  "people_linkedin",
  "people_work_history",
  "people_education_history",
];

function csvContacts() {
  const header = "First Name,Last Name,URL,Email Address,Company,Position,Connected On";
  const rows = [
    "Ada,Lovelace,https://www.linkedin.com/in/ada-lovelace,ada@example.com,Analytical,Engineer,01/15/2024",
    "Alan,Turing,https://www.linkedin.com/in/alan-turing,alan@example.com,Bletchley,Reader,02/20/2024",
  ];
  return parseLinkedInCsvUpload([
    { content: Buffer.from([header, ...rows].join("\n"), "utf8"), fileName: "Connections.csv" },
  ]);
}

function tablesOf(db: ReturnType<typeof createImportDb>): string[] {
  return db.syncChangeLogRows.map((row) => String(row["tableName"]));
}

describe("linkedIn import sync emission", () => {
  it("emits one batch for the replicated rows and omits LinkedIn child tables", async () => {
    const db = createImportDb();
    await commitLinkedInImport(createImportCtx(USER_ID, db), csvContacts());

    const sequences = new Set(db.syncChangeLogRows.map((row) => String(row["serverSequence"])));
    assert.equal(sequences.size, 1, "one emitSyncBatch call");
    assert.deepEqual(
      db.syncChangeLogRows.map((row) => row["operation"]),
      db.syncChangeLogRows.map(() => "update"),
    );

    const tables = tablesOf(db);
    assert.equal(tables.filter((table) => table === "people").length, 2);
    assert.equal(tables.filter((table) => table === "people_socials").length, 2);
    assert.equal(tables.filter((table) => table === "people_emails").length, 2);
    assert.equal(tables.filter((table) => table === "groups").length, 1);
    assert.equal(tables.filter((table) => table === "people_groups").length, 2);
    for (const child of LINKEDIN_CHILD_TABLES) {
      assert.equal(tables.includes(child), false, child);
    }
  });

  it("emits nothing when every row is skipped", async () => {
    const db = createImportDb();
    await commitLinkedInImport(createImportCtx(USER_ID, db), [
      {
        firstName: "",
        isValid: false,
        linkedinUsername: "",
      },
    ]);

    assert.equal(db.syncChangeLogRows.length, 0);
  });
});

describe("enrich sync emission", () => {
  it("emits one people update and omits LinkedIn child tables", async () => {
    const db = createImportDb({
      people: [{ firstName: "Ada", headline: null, id: PERSON_ID, userId: USER_ID }],
    });
    const linkedinWrites: string[] = [];
    Object.assign(db, {
      peopleEducationHistory: {
        createMany: async () => ({ count: 0 }),
        deleteMany: async () => ({ count: 0 }),
      },
      peopleLinkedin: {
        upsert: async ({ create }: { create: { personId: string } }) => {
          linkedinWrites.push("people_linkedin");
          return { id: "li-1", ...create };
        },
      },
      peopleWorkHistory: {
        createMany: async () => {
          linkedinWrites.push("people_work_history");
          return { count: 1 };
        },
        deleteMany: async () => ({ count: 0 }),
      },
    });

    await enrichContact(createImportCtx(USER_ID, db), PERSON_ID, {
      firstName: "Augusta",
      headline: "Mathematician",
      linkedinBio: "Wrote the notes on the engine",
      workHistory: [{ companyName: "Analytical Engines" }],
    });

    assert.deepEqual(linkedinWrites, ["people_linkedin", "people_work_history"]);
    assert.equal(db.syncChangeLogRows.length, 1);
    assert.equal(db.syncChangeLogRows[0]?.["tableName"], "people");
    assert.equal(db.syncChangeLogRows[0]?.["operation"], "update");
    assert.equal(db.syncChangeLogRows[0]?.["entityId"], PERSON_ID);
    assert.equal(
      tablesOf(db).some((table) => LINKEDIN_CHILD_TABLES.includes(table)),
      false,
    );
  });
});
