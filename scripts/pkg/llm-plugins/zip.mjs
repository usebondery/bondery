/**
 * A deterministic ZIP writer and a strict ZIP reader, built on `node:zlib` only.
 *
 * The OpenAI portal takes a ZIP of the plugin folder. The same input must give the same bytes, so
 * a release can be rebuilt and compared. The writer fixes the entry order (byte order of the path),
 * the timestamp (1980-01-01 00:00:00), the file mode (0o644), the flags, and the deflate level. It
 * writes no directory entries, no extra fields, and no zip64 records. It refuses an input that
 * would need zip64 or that breaks an OpenAI limit.
 *
 * The reader returns every entry with its raw header facts. It does not trust them: callers read
 * the data through `readEntryData`, which checks the size and the CRC.
 */
import { deflateRawSync, inflateRawSync } from "node:zlib";

/** Limits the OpenAI plugin portal enforces on an uploaded ZIP. */
const OPENAI_ZIP_LIMITS = {
  /** Compressed archive size. 100 MB, in bytes of 10^6, the stricter reading. */
  maxArchiveBytes: 100_000_000,
  maxEntries: 5000,
  /** One entry, uncompressed. */
  maxEntryBytes: 100 * 1024 * 1024,
  /** All entries, uncompressed. */
  maxExtractedBytes: 512 * 1024 * 1024,
  maxPathDepth: 20,
};

const DEFLATE_LEVEL = 9;
/** 1980-01-01 in MS-DOS date format: year 0, month 1, day 1. Time stays 00:00:00. */
const DOS_DATE = (1 << 5) | 1;
const DOS_TIME = 0;
/** Bit 11: names are UTF-8. */
const FLAG_UTF8 = 0x08_00;
const FLAG_ENCRYPTED = 0x00_01;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;
const VERSION_NEEDED = 20;
/** Made by Unix (3), spec 2.0. */
const VERSION_MADE_BY_UNIX = (3 << 8) | VERSION_NEEDED;
const FILE_MODE_REGULAR_0644 = 0o10_0644;
const UNIX_TYPE_MASK = 0o17_0000;
const UNIX_TYPE_REGULAR = 0o10_0000;
const UNIX_TYPE_DIRECTORY = 0o04_0000;
const DOS_ATTR_DIRECTORY = 0x10;

const LOCAL_SIGNATURE = 0x04_03_4b_50;
const CENTRAL_SIGNATURE = 0x02_01_4b_50;
const END_SIGNATURE = 0x06_05_4b_50;
const LOCAL_HEADER_BYTES = 30;
const CENTRAL_HEADER_BYTES = 46;
const END_RECORD_BYTES = 22;
const ZIP32_MAX = 0xff_ff_ff_ff;
const ZIP32_MAX_ENTRIES = 0xff_ff;
const MAX_COMMENT_BYTES = 0xff_ff;
const WINDOWS_DRIVE_RE = /^[A-Za-z]:/u;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the point is to find control characters
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/u;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/** CRC-32 (IEEE) of a buffer, as an unsigned integer. */
function crc32(data) {
  let crc = 0xff_ff_ff_ff;
  for (const byte of data) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

/**
 * Why an entry path is not allowed, or null when it is. Paths are relative, use `/`, have no
 * empty, `.` or `..` segment, no control character, and at most `maxPathDepth` segments.
 */
function pathProblem(path) {
  if (typeof path !== "string" || path === "") {
    return "the path is empty";
  }
  if (path.includes("\\")) {
    return "the path contains a backslash";
  }
  if (path.startsWith("/") || WINDOWS_DRIVE_RE.test(path)) {
    return "the path is absolute";
  }
  if (CONTROL_CHAR_RE.test(path)) {
    return "the path contains a control character";
  }
  const segments = path.split("/");
  if (segments.includes("..")) {
    return "the path contains a .. segment";
  }
  if (segments.some((segment) => segment === "" || segment === ".")) {
    return "the path has an empty or . segment";
  }
  if (segments.length > OPENAI_ZIP_LIMITS.maxPathDepth) {
    return `the path is deeper than ${OPENAI_ZIP_LIMITS.maxPathDepth} segments`;
  }
  return null;
}

function toBuffer(path, value) {
  if (Buffer.isBuffer(value)) {
    return value;
  }
  if (typeof value === "string") {
    return Buffer.from(value, "utf8");
  }
  throw new Error(`${path}: a ZIP entry must be a Buffer or a string (a regular file).`);
}

function compareBytes(left, right) {
  return Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
}

function localHeader({ crc, compressedSize, name, size }) {
  const header = Buffer.alloc(LOCAL_HEADER_BYTES);
  header.writeUInt32LE(LOCAL_SIGNATURE, 0);
  header.writeUInt16LE(VERSION_NEEDED, 4);
  header.writeUInt16LE(FLAG_UTF8, 6);
  header.writeUInt16LE(METHOD_DEFLATE, 8);
  header.writeUInt16LE(DOS_TIME, 10);
  header.writeUInt16LE(DOS_DATE, 12);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(compressedSize, 18);
  header.writeUInt32LE(size, 22);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(0, 28);
  return Buffer.concat([header, name]);
}

function centralHeader({ crc, compressedSize, name, offset, size }) {
  const header = Buffer.alloc(CENTRAL_HEADER_BYTES);
  header.writeUInt32LE(CENTRAL_SIGNATURE, 0);
  header.writeUInt16LE(VERSION_MADE_BY_UNIX, 4);
  header.writeUInt16LE(VERSION_NEEDED, 6);
  header.writeUInt16LE(FLAG_UTF8, 8);
  header.writeUInt16LE(METHOD_DEFLATE, 10);
  header.writeUInt16LE(DOS_TIME, 12);
  header.writeUInt16LE(DOS_DATE, 14);
  header.writeUInt32LE(crc, 16);
  header.writeUInt32LE(compressedSize, 20);
  header.writeUInt32LE(size, 24);
  header.writeUInt16LE(name.length, 28);
  // Extra field, comment, disk number, and internal attributes stay 0.
  header.writeUInt32LE((FILE_MODE_REGULAR_0644 << 16) >>> 0, 38);
  header.writeUInt32LE(offset, 42);
  return Buffer.concat([header, name]);
}

function assertWithinLimits(prepared) {
  const limits = OPENAI_ZIP_LIMITS;
  if (prepared.length === 0) {
    throw new Error("A ZIP needs at least one entry.");
  }
  if (prepared.length > limits.maxEntries) {
    throw new Error(`The ZIP has ${prepared.length} entries. OpenAI accepts ${limits.maxEntries}.`);
  }
  let extracted = 0;
  for (const { path, size } of prepared) {
    if (size > limits.maxEntryBytes) {
      throw new Error(
        `${path} is ${size} bytes. OpenAI accepts ${limits.maxEntryBytes} per entry.`,
      );
    }
    extracted += size;
  }
  if (extracted > limits.maxExtractedBytes) {
    throw new Error(
      `The ZIP extracts to ${extracted} bytes. OpenAI accepts ${limits.maxExtractedBytes}.`,
    );
  }
}

/**
 * A ZIP of `files`, a Map or an object of `path -> Buffer | string`. The same input gives the
 * same bytes.
 *
 * @param {Map<string, Buffer | string> | Record<string, Buffer | string>} files
 * @returns {Buffer}
 */
function createZip(files) {
  const entries = files instanceof Map ? [...files] : Object.entries(files);
  const prepared = entries
    .map(([path, value]) => {
      const problem = pathProblem(path);
      if (problem) {
        throw new Error(`Refusing the ZIP entry ${JSON.stringify(path)}: ${problem}.`);
      }
      const data = toBuffer(path, value);
      return { data, name: Buffer.from(path, "utf8"), path, size: data.length };
    })
    .sort((left, right) => compareBytes(left.path, right.path));
  assertWithinLimits(prepared);

  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const item of prepared) {
    const compressed = deflateRawSync(item.data, { level: DEFLATE_LEVEL });
    const facts = {
      compressedSize: compressed.length,
      crc: crc32(item.data),
      name: item.name,
      offset,
      size: item.size,
    };
    const local = Buffer.concat([localHeader(facts), compressed]);
    locals.push(local);
    centrals.push(centralHeader(facts));
    offset += local.length;
    if (offset > ZIP32_MAX) {
      throw new Error("The ZIP needs zip64, which this writer does not produce.");
    }
  }
  const centralDirectory = Buffer.concat(centrals);
  const end = Buffer.alloc(END_RECORD_BYTES);
  end.writeUInt32LE(END_SIGNATURE, 0);
  end.writeUInt16LE(prepared.length, 8);
  end.writeUInt16LE(prepared.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  const zip = Buffer.concat([...locals, centralDirectory, end]);
  if (zip.length > OPENAI_ZIP_LIMITS.maxArchiveBytes) {
    throw new Error(
      `The ZIP is ${zip.length} bytes. OpenAI accepts ${OPENAI_ZIP_LIMITS.maxArchiveBytes}.`,
    );
  }
  return zip;
}

function findEndRecord(zip) {
  const lowest = Math.max(0, zip.length - END_RECORD_BYTES - MAX_COMMENT_BYTES);
  for (let at = zip.length - END_RECORD_BYTES; at >= lowest; at -= 1) {
    if (zip.readUInt32LE(at) === END_SIGNATURE) {
      return at;
    }
  }
  throw new Error("Not a ZIP file: the end-of-central-directory record is missing.");
}

/**
 * Parse the central directory. Throws on a structure it cannot read: a bad signature, a record
 * past the end of the file, a multi-disk archive, or a zip64 marker.
 *
 * @param {Buffer} zip
 * @returns {{ name: string, flags: number, method: number, crc: number, compressedSize: number,
 *   size: number, versionMadeBy: number, externalAttributes: number, offset: number }[]}
 */
function readCentralDirectory(zip) {
  const endAt = findEndRecord(zip);
  const disk = zip.readUInt16LE(endAt + 4);
  const centralDisk = zip.readUInt16LE(endAt + 6);
  const count = zip.readUInt16LE(endAt + 10);
  const centralSize = zip.readUInt32LE(endAt + 12);
  const centralOffset = zip.readUInt32LE(endAt + 16);
  if (disk !== 0 || centralDisk !== 0 || zip.readUInt16LE(endAt + 8) !== count) {
    throw new Error("Multi-disk ZIP files are not supported.");
  }
  if (count === ZIP32_MAX_ENTRIES || centralSize === ZIP32_MAX || centralOffset === ZIP32_MAX) {
    throw new Error("The ZIP uses zip64, which OpenAI does not take.");
  }
  if (centralOffset + centralSize > endAt) {
    throw new Error("The central directory runs past the end of the file.");
  }
  const entries = [];
  let at = centralOffset;
  for (let index = 0; index < count; index += 1) {
    if (at + CENTRAL_HEADER_BYTES > endAt || zip.readUInt32LE(at) !== CENTRAL_SIGNATURE) {
      throw new Error(`Central directory record ${index} is damaged.`);
    }
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const next = at + CENTRAL_HEADER_BYTES + nameLength + extraLength + commentLength;
    if (next > endAt) {
      throw new Error(`Central directory record ${index} runs past the end of the file.`);
    }
    entries.push({
      compressedSize: zip.readUInt32LE(at + 20),
      crc: zip.readUInt32LE(at + 16),
      externalAttributes: zip.readUInt32LE(at + 38),
      flags: zip.readUInt16LE(at + 8),
      method: zip.readUInt16LE(at + 10),
      name: zip.toString("utf8", at + CENTRAL_HEADER_BYTES, at + CENTRAL_HEADER_BYTES + nameLength),
      offset: zip.readUInt32LE(at + 42),
      size: zip.readUInt32LE(at + 24),
      versionMadeBy: zip.readUInt16LE(at + 4),
    });
    at = next;
  }
  return entries;
}

/** True when the entry sets the encryption flag. */
function isEncrypted(entry) {
  return (entry.flags & FLAG_ENCRYPTED) !== 0;
}

/**
 * What kind of file an entry describes: `file`, `directory`, or `other` (a link, a device, a
 * FIFO). The writer sets Unix mode bits. A DOS-made archive carries a directory bit only.
 */
function entryKind(entry) {
  const madeBy = entry.versionMadeBy >> 8;
  if (madeBy === 3) {
    const type = (entry.externalAttributes >>> 16) & UNIX_TYPE_MASK;
    if (type === UNIX_TYPE_REGULAR || type === 0) {
      return entry.name.endsWith("/") ? "directory" : "file";
    }
    return type === UNIX_TYPE_DIRECTORY ? "directory" : "other";
  }
  if (entry.name.endsWith("/") || (entry.externalAttributes & DOS_ATTR_DIRECTORY) !== 0) {
    return "directory";
  }
  return "file";
}

/**
 * The uncompressed bytes of one entry. Throws when the local header disagrees with the central
 * record, when the entry is encrypted, when the data is damaged, or when the size or CRC differs
 * from what the central directory declares. Inflation stops at the declared size, so a forged
 * size cannot make this allocate more than `maxEntryBytes`.
 *
 * @param {Buffer} zip
 * @param {ReturnType<typeof readCentralDirectory>[number]} entry
 */
function readEntryData(zip, entry) {
  if (isEncrypted(entry)) {
    throw new Error(`${entry.name}: encrypted entries are not allowed.`);
  }
  if (entry.size > OPENAI_ZIP_LIMITS.maxEntryBytes) {
    throw new Error(`${entry.name}: declares ${entry.size} bytes, over the per-entry limit.`);
  }
  const at = entry.offset;
  if (at + LOCAL_HEADER_BYTES > zip.length || zip.readUInt32LE(at) !== LOCAL_SIGNATURE) {
    throw new Error(`${entry.name}: the local header is missing.`);
  }
  const nameLength = zip.readUInt16LE(at + 26);
  const extraLength = zip.readUInt16LE(at + 28);
  if (
    zip.toString("utf8", at + LOCAL_HEADER_BYTES, at + LOCAL_HEADER_BYTES + nameLength) !==
    entry.name
  ) {
    throw new Error(`${entry.name}: the local header names a different file.`);
  }
  const start = at + LOCAL_HEADER_BYTES + nameLength + extraLength;
  const raw = zip.subarray(start, start + entry.compressedSize);
  if (raw.length !== entry.compressedSize) {
    throw new Error(`${entry.name}: the data runs past the end of the file.`);
  }
  let data;
  if (entry.method === METHOD_STORED) {
    data = raw;
  } else if (entry.method === METHOD_DEFLATE) {
    data = inflateRawSync(raw, { maxOutputLength: Math.max(entry.size, 1) });
  } else {
    throw new Error(`${entry.name}: compression method ${entry.method} is not supported.`);
  }
  if (data.length !== entry.size) {
    throw new Error(`${entry.name}: declares ${entry.size} bytes but holds ${data.length}.`);
  }
  if (crc32(data) !== entry.crc) {
    throw new Error(`${entry.name}: the CRC-32 does not match the data.`);
  }
  return data;
}

export {
  crc32,
  createZip,
  entryKind,
  isEncrypted,
  OPENAI_ZIP_LIMITS,
  pathProblem,
  readCentralDirectory,
  readEntryData,
};
