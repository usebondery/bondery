import {
  extractUsername,
  normalizeWebsiteUrl,
  parseFullName,
  socialPlatforms,
} from "@bondery/helpers";
import { cleanPersonName, normalizeNameCase, stripNameParentheticals } from "@bondery/helpers/name";
import { normalizePhoneParts } from "@bondery/helpers/phone";
import type { PhoneType, VCardPreparedContact } from "@bondery/schemas";
import { parse as parseCsv } from "csv-parse/sync";
import type { UploadFile } from "../../../lib/data/select-fragments.js";
import { enrichPreparedAddresses } from "../../../lib/import/enrich-addresses.js";

const UFEFF_PATTERN = /^\uFEFF/u;
const EMAIL_LIKE_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const HTML_ENTITY_PATTERN = /&(?<entity>#x[0-9a-f]+|#\d+|[a-z]+);/giu;
const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};
const MAX_BIRTH_YEAR = 9999;
const MIN_BIRTH_YEAR = 1000;
const MAX_MONTH = 12;
const MAX_DAY = 31;
const SOCIAL_WEB_PLATFORMS = ["linkedin", "instagram", "facebook"] as const;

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

type PreparedAddress = VCardPreparedContact["addresses"][0];
type PreparedEmail = VCardPreparedContact["emails"][0];
type PreparedPhone = VCardPreparedContact["phones"][0];

function normalizeHeader(value: string): string {
  return value.replace(UFEFF_PATTERN, "").trim();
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

function looksLikeEmail(value: string): boolean {
  return EMAIL_LIKE_PATTERN.test(value);
}

function cleanedPersonName(raw: string): string {
  return normalizeNameCase(stripNameParentheticals(cleanPersonName(raw)));
}

function getCsvContent(files: UploadFile[]): string {
  const csvFile = files.find((file) => file.fileName.toLowerCase().endsWith(".csv"));
  if (!csvFile) {
    throw new Error("A Thunderbird address book CSV was not found in uploaded files");
  }
  return csvFile.content.toString("utf8");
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

function blankAddress(): Omit<
  PreparedAddress,
  | "addressCity"
  | "addressCountry"
  | "addressLine1"
  | "addressLine2"
  | "addressPostalCode"
  | "addressState"
  | "preferred"
  | "type"
  | "value"
> {
  return {
    addressCountryCode: null,
    addressFormatted: null,
    addressStateCode: null,
    geocodeSource: null,
    latitude: null,
    longitude: null,
    timezone: null,
    validity: "unverifiable",
  };
}

function toAddress(
  row: RawThunderbirdCsvRow,
  prefix: "Home" | "Work",
  type: "home" | "work",
  preferred: boolean,
): PreparedAddress | null {
  const addressLine1 = cell(row, `${prefix} Address`) || null;
  const addressLine2 = cell(row, `${prefix} Address 2`) || null;
  const addressCity = cell(row, `${prefix} City`) || null;
  const addressState = cell(row, `${prefix} State`) || null;
  const addressPostalCode = cell(row, `${prefix} ZipCode`) || null;
  const addressCountry = cell(row, `${prefix} Country`) || null;
  if (
    !addressLine1 &&
    !addressLine2 &&
    !addressCity &&
    !addressState &&
    !addressPostalCode &&
    !addressCountry
  ) {
    return null;
  }

  return {
    ...blankAddress(),
    addressCity,
    addressCountry,
    addressLine1,
    addressLine2,
    addressPostalCode,
    addressState,
    preferred,
    type,
    value: [addressLine1, addressCity, addressState, addressCountry].filter(Boolean).join(", "),
  };
}

function toPhone(
  raw: string,
  type: PhoneType,
  preferred: boolean,
  defaultCountry: string | null,
): PreparedPhone | null {
  if (!raw) {
    return null;
  }

  const parsed = normalizePhoneParts("", raw, { defaultCountry });
  if ("error" in parsed) {
    const digits = raw.replace(/\D/gu, "");
    if (!digits) {
      return null;
    }
    return { preferred, prefix: "", type, value: digits };
  }

  return { preferred, prefix: parsed.prefix, type, value: parsed.value };
}

function toBirthday(year: string, month: string, day: string): string | null {
  const parsedYear = Number(year);
  const parsedMonth = Number(month);
  const parsedDay = Number(day);
  if (
    !Number.isInteger(parsedYear) ||
    !Number.isInteger(parsedMonth) ||
    !Number.isInteger(parsedDay) ||
    parsedYear < MIN_BIRTH_YEAR ||
    parsedYear > MAX_BIRTH_YEAR ||
    parsedMonth < 1 ||
    parsedMonth > MAX_MONTH ||
    parsedDay < 1 ||
    parsedDay > MAX_DAY
  ) {
    return null;
  }

  return `${String(parsedYear).padStart(4, "0")}-${String(parsedMonth).padStart(2, "0")}-${String(parsedDay).padStart(2, "0")}`;
}

function addEmail(emails: PreparedEmail[], value: string, preferred: boolean): void {
  if (!value || !looksLikeEmail(value)) {
    return;
  }
  const key = value.toLowerCase();
  if (emails.some((email) => email.value.toLowerCase() === key)) {
    return;
  }
  emails.push({ preferred: preferred && emails.length === 0, type: "home", value });
}

function applyWebPage(
  fields: {
    facebook: string | null;
    instagram: string | null;
    linkedin: string | null;
    website: string | null;
  },
  url: string,
): void {
  if (!url) {
    return;
  }

  for (const platform of SOCIAL_WEB_PLATFORMS) {
    const platformConfig = socialPlatforms[platform];
    if (!platformConfig?.urlPattern.test(url)) {
      continue;
    }
    if (fields[platform] === null) {
      fields[platform] = extractUsername(platform, url) || url;
    }
    return;
  }

  if (fields.website !== null) {
    return;
  }
  fields.website = normalizeWebsiteUrl(url) ?? url;
}

function resolveNames(
  row: RawThunderbirdCsvRow,
  emails: PreparedEmail[],
): { firstName: string; lastName: string; middleName: string | null } {
  let firstName = cleanedPersonName(cell(row, "First Name"));
  let lastName = cleanedPersonName(cell(row, "Last Name"));
  let middleName: string | null = null;

  if (firstName && looksLikeEmail(firstName)) {
    addEmail(emails, firstName, emails.length === 0);
    firstName = "";
  }
  if (lastName && looksLikeEmail(lastName)) {
    addEmail(emails, lastName, emails.length === 0);
    lastName = "";
  }

  const displayName = cell(row, "Display Name");
  if (!firstName && !lastName && displayName && !looksLikeEmail(displayName)) {
    const parsedName = parseFullName(displayName);
    ({ firstName, middleName } = parsedName);
    lastName = parsedName.lastName ?? "";
  } else if (looksLikeEmail(displayName)) {
    addEmail(emails, displayName, emails.length === 0);
  }

  return { firstName, lastName, middleName };
}

function mapRow(row: RawThunderbirdCsvRow, defaultCountry: string | null): VCardPreparedContact {
  const emails: PreparedEmail[] = [];
  addEmail(emails, cell(row, "Primary Email"), true);
  addEmail(emails, cell(row, "Secondary Email"), false);
  const { firstName, lastName, middleName } = resolveNames(row, emails);

  const phones: PreparedPhone[] = [];
  const mobile = toPhone(cell(row, "Mobile Number"), "mobile", true, defaultCountry);
  const work = toPhone(cell(row, "Work Phone"), "work", false, defaultCountry);
  const home = toPhone(cell(row, "Home Phone"), "home", false, defaultCountry);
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

  const birthday = toBirthday(
    cell(row, "Birth Year"),
    cell(row, "Birth Month"),
    cell(row, "Birth Day"),
  );
  const hasName = firstName.length > 0 || lastName.length > 0;

  return {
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
  };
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

  const parsedRows = parseCsv(getCsvContent(files), {
    bom: true,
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
