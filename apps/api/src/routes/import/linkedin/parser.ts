import { SOCIAL_PLATFORM_URL_DETAILS } from "@bondery/helpers";
import { decodeContactFileBytes, legacyCharsetForCountry } from "@bondery/helpers/contact-file";
import {
  extractNameParts,
  normalizeNameCase,
  stripEmojis,
  stripNameParentheticals,
  stripNameTitles,
} from "@bondery/helpers/name";
import type { LinkedInPreparedContact } from "@bondery/schemas";
import AdmZip from "adm-zip";
import { parse as parseCsv } from "csv-parse/sync";
import type { UploadFile } from "../../../lib/data/select-fragments.js";

const HTTP_PROTOCOL_PATTERN = /^https?:\/\//iu;
const QUERY_SUFFIX_PATTERN = /\?.*$/u;
const HASH_SUFFIX_PATTERN = /#.*$/u;
const R_N_PATTERN = /\r?\n/u;

const LINKEDIN_REQUIRED_HEADERS = [
  "First Name",
  "Last Name",
  "URL",
  "Email Address",
  "Company",
  "Position",
  "Connected On",
] as const;

const LINKEDIN_HEADER_SIGNATURE = LINKEDIN_REQUIRED_HEADERS.join(",").toLowerCase();

type RawLinkedInCsvRow = {
  "First Name": string;
  "Last Name": string;
  URL: string;
  "Email Address": string;
  Company: string;
  Position: string;
  "Connected On": string;
};

function normalizeHeader(value: string): string {
  return value.trim();
}

function normalizeNullableString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseLinkedInUsername(rawUrl: string): { username: string | null; normalizedUrl: string } {
  const fallback = normalizeNullableString(rawUrl) ?? "";

  if (!fallback) {
    return { normalizedUrl: "", username: null };
  }

  try {
    const withProtocol = HTTP_PROTOCOL_PATTERN.test(fallback) ? fallback : `https://${fallback}`;
    const parsed = new URL(withProtocol);
    const segments = parsed.pathname.split("/").filter(Boolean);

    const inIndex = segments.findIndex((segment) => segment.toLowerCase() === "in");
    const afterInSegment = segments[inIndex + 1];
    const username: string | null =
      inIndex >= 0 && afterInSegment ? afterInSegment : (segments.at(-1) ?? null);

    const raw = normalizeNullableString(
      username?.replace(QUERY_SUFFIX_PATTERN, "").replace(HASH_SUFFIX_PATTERN, ""),
    );

    if (!raw) {
      return { normalizedUrl: fallback, username: null };
    }

    // Decode percent-encoding so handles are stored consistently with the
    // chrome extension, which also calls decodeURIComponent on extracted handles.
    let cleaned: string;
    try {
      cleaned = decodeURIComponent(raw);
    } catch {
      cleaned = raw;
    }

    return {
      normalizedUrl: `${SOCIAL_PLATFORM_URL_DETAILS.linkedin.profileBaseUrlWithWww}${cleaned}`,
      username: cleaned,
    };
  } catch {
    return { normalizedUrl: fallback, username: null };
  }
}

/** LinkedIn writes "Connected On" as `month/day/year`. */
const CONNECTED_ON_SLASH_SEGMENT_COUNT = 3;
const MONTHS_PER_YEAR = 12;

function parseConnectedOn(value: string): string | null {
  const normalized = normalizeNullableString(value);
  if (!normalized) {
    return null;
  }

  const directDate = new Date(normalized);
  if (!Number.isNaN(directDate.getTime())) {
    return directDate.toISOString();
  }

  const slashParts = normalized.split("/");
  if (slashParts.length === CONNECTED_ON_SLASH_SEGMENT_COUNT) {
    const [first, second, third] = slashParts;
    const month = Number(first);
    const day = Number(second);
    const year = Number(third);

    if (
      Number.isInteger(month) &&
      Number.isInteger(day) &&
      Number.isInteger(year) &&
      month >= 1 &&
      month <= MONTHS_PER_YEAR &&
      day >= 1 &&
      day <= 31
    ) {
      return new Date(Date.UTC(year, month - 1, day)).toISOString();
    }
  }

  return null;
}

/**
 * Finds `Connections.csv` in the upload, bare or inside the export ZIP, and decodes it with the
 * shared contact-file decoder, so a file that is not UTF-8 keeps its letters. The decoder also
 * removes a BOM. A CSV has no `CHARSET=`, so the user's country picks the code page when the
 * bytes are not valid UTF-8.
 */
function getConnectionsCsvContent(files: UploadFile[], defaultCountry: string | null): string {
  const decode = (bytes: Buffer): string =>
    decodeContactFileBytes(bytes, { fallbackCharset: legacyCharsetForCountry(defaultCountry) })
      .text;
  const zipFile = files.find((file) => file.fileName.toLowerCase().endsWith(".zip"));

  if (zipFile) {
    const zip = new AdmZip(zipFile.content);
    const entry = zip
      .getEntries()
      .find(
        (item: { isDirectory: boolean; entryName: string }) =>
          !item.isDirectory && item.entryName.toLowerCase().endsWith("connections.csv"),
      );

    if (!entry) {
      throw new Error("Connections.csv was not found in the ZIP file");
    }

    return decode(entry.getData());
  }

  const csvFile = files.find((file) => file.fileName.toLowerCase().endsWith("connections.csv"));
  if (!csvFile) {
    throw new Error("Connections.csv was not found in uploaded files");
  }

  return decode(csvFile.content);
}

function validateLinkedInHeaders(headers: string[]): void {
  const normalizedHeaders = headers.map(normalizeHeader);
  const isValid =
    normalizedHeaders.length === LINKEDIN_REQUIRED_HEADERS.length &&
    LINKEDIN_REQUIRED_HEADERS.every(
      (header, index) => normalizeHeader(header) === normalizedHeaders[index],
    );

  if (!isValid) {
    throw new Error(
      `Invalid LinkedIn CSV format. Expected headers: ${LINKEDIN_REQUIRED_HEADERS.join(", ")}`,
    );
  }
}

function extractLinkedInCsvDataSection(csvContent: string): string {
  const lines = csvContent.split(R_N_PATTERN);

  const headerIndex = lines.findIndex(
    (line) => line.trim().toLowerCase() === LINKEDIN_HEADER_SIGNATURE,
  );

  if (headerIndex < 0) {
    throw new Error(
      `Invalid LinkedIn CSV format. Expected headers: ${LINKEDIN_REQUIRED_HEADERS.join(", ")}`,
    );
  }

  return lines.slice(headerIndex).join("\n");
}

/**
 * Parses an uploaded LinkedIn `Connections.csv`, bare or inside the export ZIP.
 *
 * @param files Uploaded file buffers.
 * @param defaultCountry ISO country that picks the code page for a CSV that is not UTF-8.
 */
export function parseLinkedInCsvUpload(
  files: UploadFile[],
  defaultCountry: string | null = null,
): LinkedInPreparedContact[] {
  if (files.length === 0) {
    throw new Error("No files uploaded");
  }

  const csvContent = getConnectionsCsvContent(files, defaultCountry);

  const csvDataSection = extractLinkedInCsvDataSection(csvContent);

  const parsedRows = parseCsv(csvDataSection, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as RawLinkedInCsvRow[];

  if (!Array.isArray(parsedRows)) {
    throw new Error("Failed to parse CSV content");
  }

  const firstRow = parsedRows[0] as Record<string, unknown> | undefined;
  if (firstRow) {
    validateLinkedInHeaders(Object.keys(firstRow));
  }

  return parsedRows.map((row, index) => {
    const firstName = normalizeNameCase(
      stripNameTitles(
        stripNameParentheticals(stripEmojis(normalizeNullableString(row["First Name"]) ?? "")),
      ),
    );
    const rawLastName = stripNameTitles(
      stripNameParentheticals(stripEmojis(row["Last Name"] || "")),
    );
    const nameParts = extractNameParts(rawLastName);
    const cleanedMiddleName = nameParts.middleName ? normalizeNameCase(nameParts.middleName) : null;
    const cleanedLastName = normalizeNameCase(nameParts.lastName);
    const { username: linkedinUsername, normalizedUrl } = parseLinkedInUsername(row.URL || "");
    const email = normalizeNullableString(row["Email Address"]);
    const company = normalizeNullableString(row.Company);
    const position = normalizeNullableString(row.Position);
    const connectedOnRaw = normalizeNullableString(row["Connected On"]);
    const connectedAt = parseConnectedOn(row["Connected On"] || "");

    const issues: string[] = [];

    if (!firstName) {
      issues.push("Missing first name");
    }

    if (!cleanedLastName) {
      issues.push("Missing last name");
    }

    if (!linkedinUsername) {
      issues.push("Missing LinkedIn username in URL");
    }

    return {
      alreadyExists: false,
      company,
      connectedAt,
      connectedOnRaw,
      email,
      firstName,
      issues,
      isValid: issues.length === 0,
      lastName: cleanedLastName,
      linkedinUrl: normalizedUrl,
      linkedinUsername: linkedinUsername ?? "",
      middleName: cleanedMiddleName === "" ? null : cleanedMiddleName,
      position,
      tempId: `linkedin-row-${index + 1}`,
    };
  });
}
