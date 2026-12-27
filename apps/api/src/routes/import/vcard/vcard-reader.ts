import type { VCardDialect, VCardPreparedContact } from "@bondery/schemas";
import {
  detectVCardSource,
  type ParsedVCard,
  parseVCards,
  vCardToContactDraft,
} from "@bondery/vcard";
import { clampContactIdentity } from "../../../lib/contacts/clamp-identity.js";
import { ContactFileError } from "../../../lib/import/contact-file-error.js";
import { toUngeocodedAddress } from "../../../lib/import/prepared-contact.js";
import type { DecodedUpload, UploadContext, UploadReader, UploadReading } from "./reading.js";

/** The source whose files have one name field instead of a given and a family name. */
const ONE_NAME_FIELD_SOURCE = "seznam";

function normalizeString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function dialectOf(parsed: ParsedVCard[]): VCardDialect {
  const versions = new Set<string>();
  const encodings = new Set<string>();

  for (const entry of parsed) {
    if (entry.raw.version !== null) {
      versions.add(entry.raw.version);
    }
    for (const property of entry.raw.properties) {
      const encoding = property.parameters.find((parameter) => parameter.name === "ENCODING")
        ?.values[0];
      if (encoding !== undefined && encoding.length > 0) {
        encodings.add(encoding.toLowerCase());
      }
    }
  }

  return {
    encoding: encodings.size === 1 ? (Array.from(encodings)[0] ?? null) : null,
    version: versions.size === 1 ? (Array.from(versions)[0] ?? null) : null,
  };
}

function toPreparedContact(entry: ParsedVCard, context: UploadContext): VCardPreparedContact {
  const draft = vCardToContactDraft(entry.card, {
    defaultCountry: context.defaultCountry,
    nameFromFormattedName: context.source === ONE_NAME_FIELD_SOURCE,
  });
  const issues: string[] = [];

  const firstName = normalizeString(draft.firstName) ?? "";
  const middleName = normalizeString(draft.middleName);
  const lastName = normalizeString(draft.lastName);

  const hasName = firstName.length > 0 || (lastName?.length ?? 0) > 0;
  if (!hasName) {
    issues.push("Missing first and last name");
  }

  return clampContactIdentity({
    addresses: draft.addresses.map(toUngeocodedAddress),
    avatarUri: normalizeString(draft.avatarUri),
    emails: draft.emails,
    facebook: normalizeString(draft.facebook),
    firstName,
    headline: normalizeString(draft.headline),
    importantDates: draft.importantDates,
    instagram: normalizeString(draft.instagram),
    issues,
    isValid: hasName,
    lastName: lastName ?? "",
    linkedin: normalizeString(draft.linkedin),
    middleName,
    phones: draft.phones,
    signal: normalizeString(draft.signal),
    tempId: crypto.randomUUID(),
    website: normalizeString(draft.website),
    whatsapp: normalizeString(draft.whatsapp),
  });
}

const VCARD_START_PATTERN = /^BEGIN:VCARD/iu;

/**
 * Reads decoded vCard files. Each file may hold one or more cards. A card with no first or last
 * name is flagged and kept, so the preview can show it. When the user picked Seznam, the name
 * comes from the display name, because a Seznam file has one name field.
 *
 * @throws ContactFileError `import_file_invalid` when a file is not a vCard.
 */
function readVCardFiles(files: DecodedUpload[], context: UploadContext): UploadReading {
  const contacts: VCardPreparedContact[] = [];
  const allParsed: ParsedVCard[] = [];

  for (const file of files) {
    let parsed: ParsedVCard[];

    try {
      parsed = parseVCards(file.text);
    } catch (error) {
      throw new ContactFileError(`Failed to parse ${file.fileName}: invalid vCard format`, {
        cause: error,
        code: "import_file_invalid",
      });
    }

    allParsed.push(...parsed);
    contacts.push(...parsed.map((entry) => toPreparedContact(entry, context)));
  }

  return {
    contacts,
    detectedSource: detectVCardSource(allParsed).source,
    dialect: dialectOf(allParsed),
  };
}

/**
 * The vCard reader. A vCard starts with `BEGIN:VCARD`. It is also the reader the dispatcher falls
 * back to, so any other file ends with "invalid vCard format".
 */
const vCardReader: UploadReader = {
  claims: (file) => VCARD_START_PATTERN.test(file.text.trimStart()),
  extensions: [".vcf"],
  kind: "vcard",
  label: "vCard",
  read: readVCardFiles,
};

export { vCardReader };
