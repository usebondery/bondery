import { applyWebPage, looksLikeEmail, type WebPageFields } from "@bondery/helpers";
import { repairDirectoryName } from "@bondery/helpers/name";
import type { PhoneType, VCardPreparedContact } from "@bondery/schemas";
import { joinHeadline } from "@bondery/vcard";
import { clampContactIdentity } from "../../contacts/clamp-identity.js";
import {
  addPreparedEmail,
  type PreparedAddress,
  type PreparedEmail,
  type PreparedPhone,
  toPreparedAddress,
  toPreparedPhone,
} from "../prepared-contact.js";
import type { OutlookColumn } from "./columns.js";
import { parseOutlookDate, type SlashDateOrder } from "./dates.js";

/** Reads one cell of the current row, trimmed. A missing or empty cell gives `""`. */
type OutlookCell = (column: OutlookColumn) => string;

/**
 * Bondery phones are mobile, home or work. Outlook has more kinds (car, pager, radio, and so on).
 * They take the type the vCard reader gives a phone with no usable `TYPE`.
 */
const FALLBACK_PHONE_TYPE: PhoneType = "home";

/** Phone columns in the order they enter the contact. Fax and the assistant's phone are left out. */
const PHONE_COLUMNS: ReadonlyArray<{ column: OutlookColumn; type: PhoneType }> = [
  { column: "Mobile Phone", type: "mobile" },
  { column: "Home Phone", type: "home" },
  { column: "Home Phone 2", type: "home" },
  { column: "Business Phone", type: "work" },
  { column: "Business Phone 2", type: "work" },
  { column: "Company Main Phone", type: "work" },
  { column: "Other Phone", type: FALLBACK_PHONE_TYPE },
  { column: "Car Phone", type: FALLBACK_PHONE_TYPE },
  { column: "Callback", type: FALLBACK_PHONE_TYPE },
  { column: "Radio Phone", type: FALLBACK_PHONE_TYPE },
  { column: "Pager", type: FALLBACK_PHONE_TYPE },
  { column: "Telex", type: FALLBACK_PHONE_TYPE },
  { column: "TTY/TDD Phone", type: FALLBACK_PHONE_TYPE },
];

const EMAIL_COLUMNS: readonly OutlookColumn[] = [
  "E-mail Address",
  "E-mail 2 Address",
  "E-mail 3 Address",
];

/** Address blocks in the order they enter the contact. The first one is the preferred address. */
const ADDRESS_BLOCKS: ReadonlyArray<{
  city: OutlookColumn;
  country: OutlookColumn;
  postalCode: OutlookColumn;
  state: OutlookColumn;
  street: OutlookColumn;
  type: PreparedAddress["type"];
}> = [
  {
    city: "Home City",
    country: "Home Country/Region",
    postalCode: "Home Postal Code",
    state: "Home State",
    street: "Home Street",
    type: "home",
  },
  {
    city: "Business City",
    country: "Business Country/Region",
    postalCode: "Business Postal Code",
    state: "Business State",
    street: "Business Street",
    type: "work",
  },
  {
    city: "Other City",
    country: "Other Country/Region",
    postalCode: "Other Postal Code",
    state: "Other State",
    street: "Other Street",
    type: "other",
  },
];

function phoneKey(phone: PreparedPhone): string {
  return `${phone.prefix}${phone.value}`;
}

/**
 * Collects the phones of a row without duplicates. `Primary Phone` marks the preferred phone
 * when it equals another phone. Otherwise it is one more phone. With no match, the first phone
 * is preferred.
 */
function readPhones(cell: OutlookCell, defaultCountry: string | null): PreparedPhone[] {
  const phones: PreparedPhone[] = [];
  const keys = new Set<string>();

  const addUnique = (phone: PreparedPhone | null): void => {
    if (phone === null || keys.has(phoneKey(phone))) {
      return;
    }
    keys.add(phoneKey(phone));
    phones.push(phone);
  };

  for (const { column, type } of PHONE_COLUMNS) {
    addUnique(toPreparedPhone(cell(column), type, false, defaultCountry));
  }
  const primary = toPreparedPhone(
    cell("Primary Phone"),
    FALLBACK_PHONE_TYPE,
    false,
    defaultCountry,
  );
  const match =
    primary === null ? undefined : phones.find((phone) => phoneKey(phone) === phoneKey(primary));
  if (match === undefined) {
    addUnique(primary);
  }

  const preferred = match ?? phones[0];
  if (preferred !== undefined) {
    preferred.preferred = true;
  }
  return phones;
}

/** The emails of a row. `IMAddress` joins only when it is email-shaped and new. */
function readEmails(cell: OutlookCell): PreparedEmail[] {
  const emails: PreparedEmail[] = [];
  for (const column of EMAIL_COLUMNS) {
    addPreparedEmail(emails, cell(column), true);
  }
  const instantMessageAddress = cell("IMAddress");
  if (looksLikeEmail(instantMessageAddress)) {
    addPreparedEmail(emails, instantMessageAddress, false);
  }
  return emails;
}

function readAddresses(cell: OutlookCell): PreparedAddress[] {
  const addresses: PreparedAddress[] = [];
  for (const block of ADDRESS_BLOCKS) {
    const address = toPreparedAddress(
      {
        city: cell(block.city) || null,
        country: cell(block.country) || null,
        line1: cell(block.street) || null,
        line2: null,
        postalCode: cell(block.postalCode) || null,
        state: cell(block.state) || null,
      },
      block.type,
      addresses.length === 0,
    );
    if (address !== null) {
      addresses.push(address);
    }
  }
  return addresses;
}

function readImportantDates(
  cell: OutlookCell,
  slashOrder: SlashDateOrder,
): VCardPreparedContact["importantDates"] {
  const dates: NonNullable<VCardPreparedContact["importantDates"]> = [];
  const birthday = parseOutlookDate(cell("Birthday"), slashOrder);
  if (birthday !== null) {
    dates.push({ date: birthday, note: null, type: "birthday" });
  }
  const anniversary = parseOutlookDate(cell("Anniversary"), slashOrder);
  if (anniversary !== null) {
    dates.push({ date: anniversary, note: null, type: "anniversary" });
  }
  return dates.length > 0 ? dates : null;
}

/**
 * Maps one Outlook CSV row to a prepared contact.
 *
 * A directory export puts titles in `First Name` and the whole name in `Last Name`, so the name
 * goes through `repairDirectoryName`. Columns with no Bondery field (title, suffix, notes,
 * department, fax, and so on) are dropped. A row is valid when it has a first or last name.
 *
 * @param slashOrder Order of the slash dates, decided once for the whole file.
 */
function mapOutlookRow(
  cell: OutlookCell,
  defaultCountry: string | null,
  slashOrder: SlashDateOrder,
): VCardPreparedContact {
  const { firstName, lastName, middleName } = repairDirectoryName({
    firstName: cell("First Name"),
    // A title or suffix says the given slot probably holds a title. `Ma` / `Li` with neither is a
    // real name and stays as it is.
    hasTitleAffixes: cell("Title").length > 0 || cell("Suffix").length > 0,
    lastName: cell("Last Name"),
    middleName: cell("Middle Name") || null,
  });
  const hasName = firstName.length > 0 || lastName.length > 0;

  const web: WebPageFields = { facebook: null, instagram: null, linkedin: null, website: null };
  applyWebPage(web, cell("Web Page"));
  applyWebPage(web, cell("Personal Web Page"));

  return clampContactIdentity({
    addresses: readAddresses(cell),
    avatarUri: null,
    emails: readEmails(cell),
    facebook: web.facebook,
    firstName,
    headline: joinHeadline(cell("Job Title") || null, cell("Company") || null),
    importantDates: readImportantDates(cell, slashOrder),
    instagram: web.instagram,
    issues: hasName ? [] : ["Missing first and last name"],
    isValid: hasName,
    lastName,
    linkedin: web.linkedin,
    middleName,
    phones: readPhones(cell, defaultCountry),
    signal: null,
    tempId: crypto.randomUUID(),
    website: web.website,
    whatsapp: null,
  });
}

export type { OutlookCell };
export { mapOutlookRow };
