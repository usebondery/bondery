import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  crc32,
  createZip,
  entryKind,
  OPENAI_ZIP_LIMITS,
  pathProblem,
  readCentralDirectory,
  readEntryData,
} from "./llm-plugins/zip.mjs";

const REFUSING_THE_ZIP_ENTRY_U_RE = /Refusing the ZIP entry/u;
const REGULAR_FILE_U_RE = /regular file/u;
const AT_LEAST_ONE_ENTRY_U_RE = /at least one entry/u;
const ENTRIES_U_RE = /entries/u;
const NOT_A_ZIP_U_RE = /Not a ZIP/u;
const CRC_32_U_RE = /CRC-32/u;
const DECLARES_CANNOT_CREATE_U_RE = /declares|Cannot create/u;

const FILES = new Map([
  ["skills/b/SKILL.md", "b body"],
  ["README.md", "readme"],
  ["assets/icon.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3])],
  ["plugin.json", '{"name":"bondery"}\n'],
]);

describe("crc32", () => {
  it("matches the IEEE test vector", () => {
    assert.equal(crc32(Buffer.from("123456789")), 0xcb_f4_39_26);
    assert.equal(crc32(Buffer.alloc(0)), 0);
  });
});

describe("pathProblem", () => {
  it("accepts a plain relative path", () => {
    assert.equal(pathProblem("skills/a/SKILL.md"), null);
  });

  it("rejects the paths OpenAI refuses", () => {
    const bad = [
      "",
      "/etc/passwd",
      "C:/x",
      "a\\b",
      "../x",
      "a/../x",
      "a//b",
      "./a",
      "a/",
      "a\u0000b",
      Array.from({ length: 21 }, () => "d").join("/"),
    ];
    for (const path of bad) {
      assert.notEqual(pathProblem(path), null, JSON.stringify(path));
    }
    assert.equal(pathProblem(Array.from({ length: 20 }, () => "d").join("/")), null);
  });
});

describe("createZip", () => {
  it("is deterministic and independent of the input order", () => {
    const first = createZip(FILES);
    const second = createZip(new Map([...FILES].reverse()));
    assert.ok(first.equals(second));
  });

  it("sorts entries by the byte order of the path", () => {
    const names = readCentralDirectory(createZip(FILES)).map((entry) => entry.name);
    assert.deepEqual(names, ["README.md", "assets/icon.png", "plugin.json", "skills/b/SKILL.md"]);
  });

  it("fixes the timestamp, mode, flags, and method", () => {
    const zip = createZip(FILES);
    for (const entry of readCentralDirectory(zip)) {
      assert.equal(entry.method, 8);
      assert.equal(entry.flags, 0x08_00);
      assert.equal(Math.floor(entry.externalAttributes / 0x1_00_00), 0o10_0644);
      assert.equal(entryKind(entry), "file");
      // Local header time and date sit at offsets 10 and 12.
      assert.equal(zip.readUInt16LE(entry.offset + 10), 0);
      assert.equal(zip.readUInt16LE(entry.offset + 12), 0x00_21);
    }
  });

  it("round-trips every entry through the reader", () => {
    const zip = createZip(FILES);
    for (const entry of readCentralDirectory(zip)) {
      const original = FILES.get(entry.name);
      const expected = Buffer.isBuffer(original) ? original : Buffer.from(original, "utf8");
      assert.ok(readEntryData(zip, entry).equals(expected), entry.name);
    }
  });

  it("refuses unsafe paths", () => {
    for (const path of ["../x", "/abs", "a\\b", "a//b", ""]) {
      assert.throws(() => createZip(new Map([[path, "x"]])), REFUSING_THE_ZIP_ENTRY_U_RE, path);
    }
  });

  it("refuses an entry that is not a file body", () => {
    assert.throws(() => createZip(new Map([["a", { not: "a file" }]])), REGULAR_FILE_U_RE);
  });

  it("refuses an empty archive", () => {
    assert.throws(() => createZip(new Map()), AT_LEAST_ONE_ENTRY_U_RE);
  });

  it("refuses more entries than OpenAI accepts", () => {
    const many = new Map();
    for (let index = 0; index <= OPENAI_ZIP_LIMITS.maxEntries; index += 1) {
      many.set(`f${index}`, "");
    }
    assert.throws(() => createZip(many), ENTRIES_U_RE);
  });
});

describe("readCentralDirectory", () => {
  it("rejects bytes that are not a ZIP", () => {
    assert.throws(
      () => readCentralDirectory(Buffer.from("not a zip at all, just text")),
      NOT_A_ZIP_U_RE,
    );
  });

  it("detects a wrong CRC and wrong data", () => {
    const zip = createZip(FILES);
    const [first] = readCentralDirectory(zip);
    const badCrc = { ...first, crc: (first.crc + 1) % 0x1_00_00_00_00 };
    assert.throws(() => readEntryData(zip, badCrc), CRC_32_U_RE);
    const badSize = { ...first, size: first.size + 1 };
    assert.throws(() => readEntryData(zip, badSize), DECLARES_CANNOT_CREATE_U_RE);
  });

  it("does not inflate past the declared size", () => {
    const body = Buffer.alloc(10_000, 97);
    const zip = createZip(new Map([["a.txt", body]]));
    const [entry] = readCentralDirectory(zip);
    assert.throws(() => readEntryData(zip, { ...entry, size: 10 }));
  });

  it("reads a stored entry written by another tool", () => {
    const data = Buffer.from("hello");
    const name = Buffer.from("a.txt");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04_03_4b_50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02_01_4b_50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    const localPart = Buffer.concat([local, name, data]);
    const centralPart = Buffer.concat([central, name]);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06_05_4b_50, 0);
    end.writeUInt16LE(1, 8);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(centralPart.length, 12);
    end.writeUInt32LE(localPart.length, 16);
    const zip = Buffer.concat([localPart, centralPart, end]);
    const [entry] = readCentralDirectory(zip);
    assert.equal(entry.method, 0);
    assert.equal(entryKind(entry), "file");
    assert.equal(readEntryData(zip, entry).toString("utf8"), "hello");
  });
});
