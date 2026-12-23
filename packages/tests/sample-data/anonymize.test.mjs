import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { decodeText, detectCharset, encodeText, readTextFile } from "./encoding.mjs";
import { logicalProperties } from "./verify-structure.mjs";

const YEARLESS_1604_EXTENDED = /^1604-\d{2}-\d{2}$/u;
const YEARLESS_1604_BASIC = /^1604\d{4}$/u;
const YEARLESS_DASH_EXTENDED = /^--\d{2}-\d{2}$/u;
const YEARLESS_DASH_BASIC = /^--\d{4}$/u;
const DATED_BIRTHDAY = /^(?!1604)\d{4}-\d{2}-\d{2}$/u;

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "anonymize.mjs");
const INSTAGRAM_ZIP = path.join(HERE, "instagram", "instagram-export.zip");

const instagramPath = "connections/followers_and_following/";
const VCARD_BOUNDARY = /^BEGIN:VCARD$/mu;
const VCARD_END = /^END:VCARD$/mu;
const SPACED_NAME = /^\S+ \S+/u;
const NULLISH_SUBSTITUTE = /undefined|null\r\n/u;

async function withTempDir(run) {
  const dir = await mkdtemp(path.join(tmpdir(), "bondery-anonymize-test-"));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

/**
 * Narrows a `JSON.parse` result to `unknown`, because Biome rejects returning `any`.
 * @param {unknown} value
 * @returns {unknown}
 */
function asUnknown(value) {
  return value;
}

async function anonymize(kind, input, output) {
  await execFileAsync(process.execPath, [SCRIPT, kind, "--input", input, "--output", output]);
}

/**
 * Reads one entry from a ZIP with `adm-zip`, which works on every platform. Shelling out does not:
 * `unzip` is absent on Windows and GNU tar cannot read a ZIP on Linux CI.
 * @returns {Promise<unknown>} Parsed JSON. Callers narrow it before use.
 */
async function readZipEntry(zipPath, name) {
  const { default: AdmZip } = await import("adm-zip");
  const entry = new AdmZip(zipPath).getEntry(name);
  assert.ok(entry, `${name} missing from ${zipPath}`);
  return asUnknown(JSON.parse(entry.getData().toString("utf8")));
}

describe("anonymize instagram", () => {
  it("gives each record one identity across title, href and label values", async () => {
    await withTempDir(async (dir) => {
      const output = path.join(dir, "instagram.zip");
      await anonymize("instagram", INSTAGRAM_ZIP, output);

      const following = (await readZipEntry(output, `${instagramPath}following.json`))
        .relationships_following;
      assert.ok(following.length > 0);
      for (const record of following) {
        const [data] = record.string_list_data;
        assert.equal(
          data.href.split("/").at(-1),
          record.title,
          `record ${record.title} disagrees with its href`,
        );
        assert.ok(Number.isInteger(data.timestamp), "timestamp must stay an integer");
      }

      const closeFriends = await readZipEntry(output, `${instagramPath}close_friends.json`);
      const labelled = closeFriends.map((record) =>
        Object.fromEntries(
          record.label_values.map((entry) => [entry.label.toLowerCase(), entry.value]),
        ),
      );
      // A real export leaves `URL` empty on some close-friend records, and the fixture keeps
      // that. A present URL must name the same account as `Username`.
      const mismatched = labelled
        .filter((labels) => labels.url !== "" && labels.url.split("/").at(-1) !== labels.username)
        .map((labels) => labels.username);
      assert.deepEqual(mismatched, [], "a close friend URL must match its username");

      const untrimmed = labelled.filter((labels) => labels.name !== labels.name.trim());
      assert.deepEqual(untrimmed, [], "a substituted name must not carry padding");

      const badTimestamps = closeFriends.filter((record) => !Number.isInteger(record.timestamp));
      assert.deepEqual(badTimestamps, [], "every close friend keeps an integer timestamp");
    });
  });

  it("replaces every handle with a name from the base contact table", async () => {
    await withTempDir(async (dir) => {
      const output = path.join(dir, "instagram.zip");
      await anonymize("instagram", INSTAGRAM_ZIP, output);
      const base = JSON.parse(await readFile(path.join(HERE, "base-contact-values.json"), "utf8"));
      const known = new Set(base.contacts.map((contact) => contact.instagram));
      const following = (await readZipEntry(output, `${instagramPath}following.json`))
        .relationships_following;
      for (const record of following) {
        assert.ok(known.has(record.title), `${record.title} is not in base-contact-values.json`);
      }
    });
  });

  it("is deterministic across runs", async () => {
    await withTempDir(async (dir) => {
      const first = path.join(dir, "first.zip");
      const second = path.join(dir, "second.zip");
      await anonymize("instagram", INSTAGRAM_ZIP, first);
      await anonymize("instagram", INSTAGRAM_ZIP, second);
      const read = async (zipPath) =>
        (await readZipEntry(zipPath, `${instagramPath}following.json`)).relationships_following;
      assert.deepEqual(await read(first), await read(second));
    });
  });
});

describe("anonymize vcf", () => {
  const INPUT = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Real;Person;;;",
    "FN:Person Real",
    "ORG:RealCorp",
    "TITLE:Boss",
    "TEL;type=CELL:+15551234567",
    "EMAIL;type=INTERNET:real@real.corp",
    "ADR;type=HOME:;;1 Real Street;RealCity;RealState;12345;RealLand",
    "BDAY:1990-01-01",
    "CATEGORIES:Real Group",
    "NOTE:private note",
    "END:VCARD",
  ].join("\r\n");

  it("removes the source identity from every property the base table covers", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.vcf");
      const output = path.join(dir, "out.vcf");
      await writeFile(input, `${INPUT}\r\n`, "utf8");
      await anonymize("vcf", input, output);

      const text = await readFile(output, "utf8");
      for (const leaked of [
        "Person",
        "RealCorp",
        "Boss",
        "15551234567",
        "real@real.corp",
        "RealCity",
        "RealState",
        "12345",
        "RealLand",
        "Real Group",
        "private note",
      ]) {
        assert.equal(text.includes(leaked), false, `${leaked} survived anonymization`);
      }
      assert.match(text, VCARD_BOUNDARY);
      assert.match(text, VCARD_END);
      assert.equal(text.includes("BEGIN:BEGIN"), false, "a property name must not be duplicated");
      assert.equal(text.includes("END:END"), false, "a property name must not be duplicated");
    });
  });

  it("drops a property the base table has no substitute for", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.vcf");
      const output = path.join(dir, "out.vcf");
      await writeFile(
        input,
        `${INPUT.replace("BDAY:1990-01-01", "BDAY:1990-01-01\r\nX-NICKNAME:RealNick")}\r\n`,
        "utf8",
      );
      await anonymize("vcf", input, output);
      const text = await readFile(output, "utf8");
      assert.equal(text.includes("RealNick"), false);
      assert.equal(NULLISH_SUBSTITUTE.test(text), false, "a substitute printed as null");
    });
  });

  it("never writes a null or undefined substitute into the fixture", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.vcf");
      const output = path.join(dir, "out.vcf");
      await writeFile(input, `${INPUT}\r\n`, "utf8");
      await anonymize("vcf", input, output);
      const text = await readFile(output, "utf8");
      assert.equal(text.includes(":null"), false);
      assert.equal(text.includes(":undefined"), false);
      assert.equal(text.includes(";undefined"), false);
    });
  });
});

describe("anonymize thunderbird", () => {
  const HEADER =
    "First Name,Last Name,Display Name,Nickname,Primary Email,Secondary Email,Screen Name,Work Phone,Home Phone,Fax Number,Pager Number,Mobile Number,Home Address,Home Address 2,Home City,Home State,Home ZipCode,Home Country,Work Address,Work Address 2,Work City,Work State,Work ZipCode,Work Country,Job Title,Department,Organization,Web Page 1,Web Page 2,Birth Year,Birth Month,Birth Day,Custom 1,Custom 2,Custom 3,Custom 4,Notes";
  const FILLED =
    'Person,Real,"Person Real",Nick,real@real.corp,second@real.corp,realscreen,+15551234567,,fax,pager,+15557654321,1 Real Street,Unit 2,RealCity,RealState,12345,RealLand,,,,,,,,,Boss,Ops,RealCorp,https://real.corp,https://other.real,1990,1,1,custom1,,,private note';
  const EMPTY_ROW = ",".repeat(36);

  it("removes the source identity from every filled cell", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.csv");
      const output = path.join(dir, "out.csv");
      await writeFile(input, `${HEADER}\n${FILLED}\n${EMPTY_ROW}\n`, "utf8");
      await anonymize("thunderbird", input, output);

      const text = await readFile(output, "utf8");
      for (const leaked of [
        "Person",
        "RealCorp",
        "Boss",
        "15551234567",
        "real@real.corp",
        "second@real.corp",
        "RealCity",
        "RealState",
        "12345",
        "RealLand",
        "private note",
        "realscreen",
      ]) {
        assert.equal(text.includes(leaked), false, `${leaked} survived anonymization`);
      }
      assert.equal(text.includes("undefined"), false);
      assert.equal(text.includes("null"), false);
    });
  });

  it("keeps empty cells empty and filled cells filled", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.csv");
      const output = path.join(dir, "out.csv");
      await writeFile(input, `${HEADER}\n${FILLED}\n${EMPTY_ROW}\n`, "utf8");
      await anonymize("thunderbird", input, output);

      const { occupancyMask, parseCsv } = await import("./csv.mjs");
      const source = parseCsv(await readFile(input, "utf8"));
      const fixture = parseCsv(await readFile(output, "utf8"));
      assert.deepEqual(source.headers, fixture.headers);
      assert.equal(fixture.records.length, 2);
      assert.deepEqual(
        occupancyMask(source.records, source.headers.length),
        occupancyMask(fixture.records, fixture.headers.length),
      );
    });
  });

  it("is deterministic across runs", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.csv");
      const first = path.join(dir, "first.csv");
      const second = path.join(dir, "second.csv");
      await writeFile(input, `${HEADER}\n${FILLED}\n`, "utf8");
      await anonymize("thunderbird", input, first);
      await anonymize("thunderbird", input, second);
      assert.equal(await readFile(first, "utf8"), await readFile(second, "utf8"));
    });
  });
});

describe("anonymize vcf line endings", () => {
  const INPUT = ["BEGIN:VCARD", "VERSION:3.0", "FN:Person Real", "END:VCARD"].join("\n");

  it("keeps an LF source on LF, including the trailing newline", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.vcf");
      const output = path.join(dir, "out.vcf");
      const source = `${INPUT}\n`;
      await writeFile(input, source, "utf8");
      await anonymize("vcf", input, output);
      const text = await readFile(output, "utf8");
      assert.equal(text.includes("\r\n"), false);
      assert.equal(text.endsWith("\n"), true);
      assert.equal(text.split("\n").length, source.split("\n").length);
    });
  });
});

const NON_ASCII = /[\u0080-￿]/u;
const BARE_LF = /(?<!\r)\n/u;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const FAMILY_ONLY_NAME = /^[^;]+;;;$/u;
const SLASH_DATE = /^\d{1,2}\/\d{1,2}\/\d{4}$/u;

describe("anonymize a classic Outlook vCard", () => {
  const PHOTO_LINES = [
    " /9j/4AAQSkZJRgABAQEAwADAAAD/2wBDAAcFBQYFBAcGBQYIBwcIChELCgkJChUPEAwRGBUa",
    " GRgVGBcbHichGx0lHRcYIi4iJSgpKywrGiAvMy8qMicqKyr/2wBDAQcICAoJChQLCxQqHBgc",
    " KioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKir/wAAR",
  ];
  const DESIGN =
    '<card xmlns="http://schemas.microsoft.com/office/outlook/12/electronicbusinesscards" ver="1.0" layout="left" bgcolor="ffffff"><fld prop="name" align="left"/></card>';
  const INPUT = [
    "BEGIN:VCARD",
    "VERSION:2.1",
    "N;LANGUAGE=cs;CHARSET=windows-1250:Jan Řehák;MSc;;Bc. et Bc.;Ph. D.",
    "FN;CHARSET=windows-1250:Bc. et Bc. Jan Řehák, MSc, Ph.D.",
    "X-MS-OL-DEFAULT-POSTAL-ADDRESS:0",
    "EMAIL;PREF;INTERNET:jan.rehak@real.corp",
    "X-MS-CARDPICTURE;TYPE=JPEG;ENCODING=BASE64:",
    ...PHOTO_LINES,
    "",
    `X-MS-OL-DESIGN;CHARSET=utf-8:${DESIGN}`,
    "REV:20261203T153324Z",
    "END:VCARD",
    "",
  ].join("\r\n");

  async function run(dir) {
    const input = path.join(dir, "in.vcf");
    const output = path.join(dir, "out.vcf");
    await writeFile(input, encodeText(INPUT, "windows-1250"));
    await anonymize("vcf", input, output);
    const bytes = await readFile(output);
    const charset = detectCharset(bytes);
    const text = decodeText(bytes, charset);
    return { charset, properties: logicalProperties(text), text };
  }

  it("writes the fixture in the charset of the source, with non-ASCII letters kept", async () => {
    await withTempDir(async (dir) => {
      const { charset, properties, text } = await run(dir);
      assert.equal(charset, "windows-1250", "the fixture must still need a charset decoder");
      const [family] = properties.find((item) => item.name === "N").value.split(";");
      assert.match(family, NON_ASCII);
      assert.equal(BARE_LF.test(text), false, "the CRLF line ending must survive");
    });
  });

  it("keeps titles where the source has them and replaces the name between them", async () => {
    await withTempDir(async (dir) => {
      const { properties, text } = await run(dir);
      const [family, given, additional, prefix, suffix] = properties
        .find((item) => item.name === "N")
        .value.split(";");
      assert.match(family, SPACED_NAME, "the family slot holds the whole synthetic name");
      assert.equal(given, "MSc");
      assert.equal(additional, "");
      assert.equal(prefix, "Bc. et Bc.");
      assert.equal(suffix, "Ph. D.");

      const display = properties.find((item) => item.name === "FN").value;
      assert.equal(display.startsWith("Bc. et Bc. "), true);
      assert.equal(display.endsWith(", MSc, Ph.D."), true);
      for (const leaked of ["Řehák", "Rehak", "real.corp"]) {
        assert.equal(text.includes(leaked), false, `${leaked} survived anonymization`);
      }
    });
  });

  it("keeps the Outlook layout properties and the photo size", async () => {
    await withTempDir(async (dir) => {
      const { properties } = await run(dir);
      const propertyValue = (name) => properties.find((item) => item.name === name)?.value;
      assert.equal(propertyValue("X-MS-OL-DESIGN"), DESIGN);
      assert.equal(propertyValue("X-MS-OL-DEFAULT-POSTAL-ADDRESS"), "0");
      assert.equal(propertyValue("REV"), "20261203T153324Z");

      const photo = propertyValue("X-MS-CARDPICTURE");
      assert.equal(photo.length, PHOTO_LINES.map((line) => line.slice(1)).join("").length);
      assert.equal(photo.startsWith("/9j/"), true, "the photo must stay a JPEG");
    });
  });
});

describe("anonymize a Seznam-style vCard", () => {
  const card = (index) =>
    [
      "BEGIN:VCARD",
      "VERSION:4.0",
      `FN:nekdo${index}`,
      `N:nekdo${index};;;`,
      "URL:web",
      "ORG:org",
      "TITLE:pozice",
      "NOTE:poznamka",
      "ADR:;;ulice;mesto;;psc;stat",
      "TEL:777777",
      "EMAIL:email@as.cz",
      "END:VCARD",
    ].join("\r\n");
  // Many cards, so some base contacts without a website or an organization are chosen.
  const INPUT = Array.from({ length: 40 }, (_, index) => card(index)).join("\r\n");

  it("keeps a family-only name, an empty region and a filled field a contact lacks", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "in.vcf");
      const output = path.join(dir, "out.vcf");
      await writeFile(input, INPUT, "utf8");
      await anonymize("vcf", input, output);
      const text = await readFile(output, "utf8");
      const cards = logicalProperties(text).reduce((groups, property) => {
        if (property.name === "BEGIN") {
          groups.push(new Map());
        } else if (property.name !== "") {
          groups.at(-1).set(property.name, property.value);
        }
        return groups;
      }, []);

      assert.equal(cards.length, 40);
      for (const properties of cards) {
        assert.match(properties.get("N"), FAMILY_ONLY_NAME, "a family-only name stays family-only");
        const address = properties.get("ADR").split(";");
        assert.equal(address[4], "", "an empty region stays empty");
        for (const position of [2, 3, 5, 6]) {
          assert.notEqual(address[position], "", `address field ${position} must stay filled`);
        }
        for (const name of ["ORG", "TITLE", "URL", "NOTE", "TEL", "EMAIL"]) {
          assert.notEqual(properties.get(name), "", `${name} was filled in the source`);
        }
      }
      assert.equal(
        text.endsWith("END:VCARD"),
        true,
        "no final newline in the source, none in the fixture",
      );
      for (const leaked of ["nekdo", "ulice", "mesto", "poznamka", "email@as.cz", "777777"]) {
        assert.equal(text.includes(leaked), false, `${leaked} survived anonymization`);
      }
    });
  });
});

describe("anonymize outlook-csv", () => {
  const HEADER =
    "First Name,Middle Name,Last Name,Title,Suffix,E-mail Address,Business Phone,IMAddress,Department,Company,Job Title,Birthday,Notes";
  const ROWS = [
    "Jan,,Řehák,,,jan@real.corp,+420 111 222 333,xreh@real.corp,RealDept,,Boss,3/4/1990,private note",
    "MSc,,Eva Černá,Bc. et Bc.,Ph. D.,eva@real.corp,,,,,,,",
  ];
  const INPUT = `﻿${HEADER}\r\n${ROWS.join("\r\n")}\r\n`;

  async function run(dir) {
    const input = path.join(dir, "in.csv");
    const output = path.join(dir, "out.csv");
    await writeFile(input, INPUT, "utf8");
    await anonymize("outlook-csv", input, output);
    const { occupancyMask, parseCsv } = await import("./csv.mjs");
    const { text } = await readTextFile(output);
    return { fixture: parseCsv(text), occupancyMask, source: parseCsv(INPUT), text };
  }

  it("keeps the byte-order mark, the line ending, and which cells are filled", async () => {
    await withTempDir(async (dir) => {
      const { fixture, occupancyMask, source, text } = await run(dir);
      assert.equal(text.startsWith("﻿"), true);
      assert.equal(BARE_LF.test(text), false, "the CRLF line ending must survive");
      assert.deepEqual(source.headers, fixture.headers);
      assert.deepEqual(
        occupancyMask(source.records, source.headers.length),
        occupancyMask(fixture.records, fixture.headers.length),
      );
    });
  });

  it("keeps the shape of each filled cell", async () => {
    await withTempDir(async (dir) => {
      const { fixture } = await run(dir);
      const [normal] = fixture.records;
      const cell = (header) => normal[fixture.headers.indexOf(header)];
      assert.match(cell("E-mail Address"), EMAIL_SHAPE);
      assert.match(cell("IMAddress"), EMAIL_SHAPE, "an email-like IM address stays email-like");
      assert.match(cell("Birthday"), SLASH_DATE, "the source date layout survives");
      assert.notEqual(cell("Department"), "");
      assert.equal(cell("Company"), "", "an empty cell stays empty");
    });
  });

  it("keeps titles in the first-name slot and the whole name in the last-name slot", async () => {
    await withTempDir(async (dir) => {
      const { fixture } = await run(dir);
      const [, row] = fixture.records;
      const cell = (header) => row[fixture.headers.indexOf(header)];
      assert.equal(cell("First Name"), "MSc");
      assert.equal(cell("Title"), "Bc. et Bc.");
      assert.equal(cell("Suffix"), "Ph. D.");
      assert.match(cell("Last Name"), SPACED_NAME);
    });
  });

  it("removes the source identity", async () => {
    await withTempDir(async (dir) => {
      const { text } = await run(dir);
      for (const leaked of [
        "Řehák",
        "Rehak",
        "Černá",
        "real.corp",
        "Boss",
        "RealDept",
        "private",
      ]) {
        assert.equal(text.includes(leaked), false, `${leaked} survived anonymization`);
      }
    });
  });
});

describe("anonymize vcf dates without a year", () => {
  it("keeps the 1604 and -- forms with a synthetic month and day", async () => {
    await withTempDir(async (dir) => {
      const input = path.join(dir, "source.vcf");
      const output = path.join(dir, "output.vcf");
      const sources = ["1604-01-02", "16040102", "--01-02", "--0102", "1970-01-02"];
      const cards = sources.map(
        (date) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Real Person\r\nBDAY:${date}\r\nEND:VCARD`,
      );
      await writeFile(input, `${cards.join("\r\n")}\r\n`);

      await anonymize("vcf", input, output);

      const values = [...(await readFile(output, "utf8")).matchAll(/^BDAY:(?<date>\S+)/gmu)].map(
        (match) => match.groups.date,
      );
      assert.match(values[0], YEARLESS_1604_EXTENDED);
      assert.match(values[1], YEARLESS_1604_BASIC);
      assert.match(values[2], YEARLESS_DASH_EXTENDED);
      assert.match(values[3], YEARLESS_DASH_BASIC);
      assert.match(values[4], DATED_BIRTHDAY);
    });
  });
});
