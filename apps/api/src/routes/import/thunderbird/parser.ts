import { applyWebPage, looksLikeEmail, parseFullName } from "@bondery/helpers";
import { decodeContactFileBytes, legacyCharsetForCountry } from "@bondery/helpers/contact-file";
import { cleanPersonName, normalizeNameCase, stripNameParentheticals } from "@bondery/helpers/name";
import type { VCardPreparedContact } from "@bondery/schemas";
import { parse as parseCsv } from "csv-parse/sync";
import { clampContactIdentity } from "../../../lib/contacts/clamp-identity.js";
import type { UploadFile } from "../../../lib/data/select-fragments.js";
import { enrichPreparedAddresses } from "../../../lib/import/enrich-addresses.js";
import {
  addPreparedEmail,
  type PreparedAddress,
  type PreparedEmail,
  type PreparedPhone,
  toIsoDate,
  toPreparedAddress,
  toPreparedPhone,
} from "../../../lib/import/prepared-contact.js";

const HTML_ENTITY_PATTERN = /&(?<entity>#x[0-9a-f]+|#\d+|[a-z]+);/giu;
const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

const THUNDERBIRD_REQUIRED_HEADERS = [
  "First Name",
  "Last Name",
  "Display Name",
  "Nickname",
  "Primary Email",
  "Secondary Email",
  "Screen Name",
  "Work Phone",
  "Home Phone",
  "Fax Number",
  "Pager Number",
  "Mobile Number",
  "Home Address",
  "Home Address 2",
  "Home City",
  "Home State",
  "Home ZipCode",
  "Home Country",
  "Work Address",
  "Work Address 2",
  "Work City",
  "Work State",
  "Work ZipCode",
  "Work Country",
  "Job Title",
  "Department",
  "Organization",
  "Web Page 1",
  "Web Page 2",
  "Birth Year",
  "Birth Month",
  "Birth Day",
  "Custom 1",
  "Custom 2",
  "Custom 3",
  "Custom 4",
  "Notes",
] as const;

type ThunderbirdHeader = (typeof THUNDERBIRD_REQUIRED_HEADERS)[number];

type RawThunderbirdCsvRow = Record<ThunderbirdHeader, string>;

function normalizeHeader(value: string): string {
  return value.trim();
}

function decodeHtmlEntities(value: string): string {
  return value.replace(HTML_ENTITY_PATTERN, (match, entity: string | undefined) => {
    if (entity === undefined) {
      return match;
    }
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isNaN(code) ? match : String.fromCodePoint(code);
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isNaN(code) ? match : String.fromCodePoint(code);
    }
    return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function cell(row: RawThunderbirdCsvRow, header: ThunderbirdHeader): string {
  const raw = row[header];
  if (typeof raw !== "string") {
    return "";
  }
  return decodeHtmlEntities(raw).trim();
}

function cleanedPersonName(raw: string): string {
  return normalizeNameCase(stripNameParentheticals(cleanPersonName(raw)));
}

/**
 * Decodes the CSV with the shared contact-file decoder, so a file that is not UTF-8 keeps its
 * letters. The decoder also removes a BOM. A CSV has no `CHARSET=`, so the user's country picks
 * the code page when the bytes are not valid UTF-8.
 */
function getCsvContent(files: UploadFile[], defaultCountry: string | null): string {
  const csvFile = files.find((file) => file.fileName.toLowerCase().endsWith(".csv"));
  if (!csvFile) {
    throw new Error("A Thunderbird address book CSV was not found in uploaded files");
  }
  return decodeContactFileBytes(csvFile.content, {
    fallbackCharset: legacyCharsetForCountry(defaultCountry),
  }).text;
}

function validateThunderbirdHeaders(headers: string[]): void {
  const normalizedHeaders = headers.map(normalizeHeader);
  const isValid =
    normalizedHeaders.length === THUNDERBIRD_REQUIRED_HEADERS.length &&
    THUNDERBIRD_REQUIRED_HEADERS.every(
      (header, index) => normalizeHeader(header) === normalizedHeaders[index],
    );

  if (!isValid) {
    throw new Error(
      `Invalid Thunderbird CSV format. Expected headers: ${THUNDERBIRD_REQUIRED_HEADERS.join(", ")}`,
    );
  }
}

function toAddress(
  row: RawThunderbirdCsvRow,
  prefix: "Home" | "Work",
  type: "home" | "work",
  preferred: boolean,
): PreparedAddress | null {
  return toPreparedAddress(
    {
      city: cell(row, `${prefix} City`) || null,
      country: cell(row, `${prefix} Country`) || null,
      line1: cell(row, `${prefix} Address`) || null,
      line2: cell(row, `${prefix} Address 2`) || null,
      postalCode: cell(row, `${prefix} ZipCode`) || null,
      state: cell(row, `${prefix} State`) || null,
    },
    type,
    preferred,
  );
}

function resolveNames(
  row: RawThunderbirdCsvRow,
  emails: PreparedEmail[],
): { firstName: string; lastName: string; middleName: string | null } {
  let firstName = cleanedPersonName(cell(row, "First Name"));
  let lastName = cleanedPersonName(cell(row, "Last Name"));
  let middleName: string | null = null;

  if (firstName && looksLikeEmail(firstName)) {
    addPreparedEmail(emails, firstName, emails.length === 0);
    firstName = "";
  }
  if (lastName && looksLikeEmail(lastName)) {
    addPreparedEmail(emails, lastName, emails.length === 0);
    lastName = "";
  }

  const displayName = cell(row, "Display Name");
  if (!firstName && !lastName && displayName && !looksLikeEmail(displayName)) {
    const parsedName = parseFullName(displayName);
    ({ firstName, middleName } = parsedName);
    lastName = parsedName.lastName ?? "";
  } else if (looksLikeEmail(displayName)) {
    addPreparedEmail(emails, displayName, emails.length === 0);
  }

  return { firstName, lastName, middleName };
}

function mapRow(row: RawThunderbirdCsvRow, defaultCountry: string | null): VCardPreparedContact {
  const emails: PreparedEmail[] = [];
  addPreparedEmail(emails, cell(row, "Primary Email"), true);
  addPreparedEmail(emails, cell(row, "Secondary Email"), false);
  const { firstName, lastName, middleName } = resolveNames(row, emails);

  const phones: PreparedPhone[] = [];
  const mobile = toPreparedPhone(cell(row, "Mobile Number"), "mobile", true, defaultCountry);
  const work = toPreparedPhone(cell(row, "Work Phone"), "work", false, defaultCountry);
  const home = toPreparedPhone(cell(row, "Home Phone"), "home", false, defaultCountry);
  if (mobile) {
    phones.push(mobile);
  }
  if (work) {
    phones.push({ ...work, preferred: phones.length === 0 });
  }
  if (home) {
    phones.push({ ...home, preferred: phones.length === 0 });
  }

  const homeAddress = toAddress(row, "Home", "home", true);
  const workAddress = toAddress(row, "Work", "work", homeAddress === null);
  const addresses = [homeAddress, workAddress].filter(
    (addr): addr is PreparedAddress => addr !== null,
  );
  if (addresses.length === 1 && addresses[0]) {
    addresses[0].preferred = true;
  }

  const socials = { facebook: null, instagram: null, linkedin: null, website: null };
  applyWebPage(socials, cell(row, "Web Page 1"));
  applyWebPage(socials, cell(row, "Web Page 2"));

  const title = cell(row, "Job Title") || null;
  const organization = cell(row, "Organization") || null;
  const headline =
    [title, organization ? `@${organization}` : null].filter(Boolean).join(" ") || null;

  const birthday = toIsoDate(
    cell(row, "Birth Year"),
    cell(row, "Birth Month"),
    cell(row, "Birth Day"),
  );
  const hasName = firstName.length > 0 || lastName.length > 0;

  return clampContactIdentity({
    addresses,
    avatarUri: null,
    emails,
    facebook: socials.facebook,
    firstName,
    headline,
    importantDates: birthday ? [{ date: birthday, note: null, type: "birthday" }] : null,
    instagram: socials.instagram,
    issues: hasName ? [] : ["Missing first and last name"],
    isValid: hasName,
    lastName,
    linkedin: socials.linkedin,
    middleName,
    phones,
    signal: null,
    tempId: crypto.randomUUID(),
    website: socials.website,
    whatsapp: null,
  });
}

/**
 * Parses an uploaded Thunderbird Address Book CSV and returns prepared contacts.
 *
 * A row is valid when it has a first or last name after HTML-entity decoding and name cleaning.
 * An email stored in a name column is moved to emails and does not count as a name.
 *
 * @param files Uploaded CSV file buffers.
 * @param defaultCountry ISO country used to split national phone numbers.
 */
export async function parseThunderbirdCsvUpload(
  files: UploadFile[],
  defaultCountry: string | null = null,
): Promise<VCardPreparedContact[]> {
  if (files.length === 0) {
    throw new Error("No files uploaded");
  }

  const parsedRows = parseCsv(getCsvContent(files, defaultCountry), {
    columns: true,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  }) as RawThunderbirdCsvRow[];

  if (!Array.isArray(parsedRows)) {
    throw new Error("Failed to parse CSV content");
  }

  const firstRow = parsedRows[0] as Record<string, unknown> | undefined;
  if (firstRow) {
    validateThunderbirdHeaders(Object.keys(firstRow));
  }

  const contacts = parsedRows.map((row) => mapRow(row, defaultCountry));
  await enrichPreparedAddresses(contacts);
  return contacts;
}
