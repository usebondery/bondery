import type { VCardDialect, VCardPreparedContact, VCardSourceId } from "@bondery/schemas";
import {
  detectVCardSource,
  type ParsedVCard,
  parseVCards,
  vCardToContactDraft,
} from "@bondery/vcard";
import type { UploadFile } from "../../../lib/data/select-fragments.js";
import { enrichPreparedAddresses } from "../../../lib/import/enrich-addresses.js";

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

interface ParsedVCardUpload {
  contacts: VCardPreparedContact[];
  detectedSource: VCardSourceId | null;
  dialect: VCardDialect;
}

/**
 * Parses uploaded .vcf files, validates addresses via geocoding, and returns
 * normalized contacts ready for preview and import.
 *
 * Each file may contain one or more vCard entries. Invalid entries (missing first+last name)
 * are flagged but still included so the user can see them in the preview.
 *
 * Address validation runs during parse so the commit step becomes a pure DB insert:
 *  - Addresses where the street geocodes successfully are marked "valid" (city-level
 *    coordinates + confirmed street).
 *  - Addresses without a street, or whose street cannot be confirmed by the geocoder,
 *    are marked "unverifiable" and imported with city-level coordinates (or none).
 *  - No addresses are silently dropped — geocoder coverage gaps should not prevent import.
 *
 * @param files Uploaded .vcf file buffers.
 * @returns Prepared contacts plus the detected source and dialect.
 */
export async function parseVCardUploadResult(
  files: UploadFile[],
  defaultCountry: string | null = null,
): Promise<ParsedVCardUpload> {
  if (files.length === 0) {
    throw new Error("No files uploaded");
  }

  const contacts: VCardPreparedContact[] = [];
  const allParsed: ParsedVCard[] = [];

  for (const file of files) {
    const content = file.content.toString("utf8");
    let parsed: ReturnType<typeof parseVCards>;

    try {
      parsed = parseVCards(content);
    } catch (error) {
      throw new Error(`Failed to parse ${file.fileName}: invalid vCard format`, { cause: error });
    }

    allParsed.push(...parsed);

    for (const entry of parsed) {
      const draft = vCardToContactDraft(entry.card, { defaultCountry });
      const issues: string[] = [];

      const firstName = normalizeString(draft.firstName) ?? "";
      const middleName = normalizeString(draft.middleName);
      const lastName = normalizeString(draft.lastName);

      const hasName = firstName.length > 0 || (lastName?.length ?? 0) > 0;
      if (!hasName) {
        issues.push("Missing first and last name");
      }

      contacts.push({
        addresses: draft.addresses.map((addr) => ({
          ...addr,
          addressCountryCode: null,
          addressFormatted: null,
          addressStateCode: null,
          geocodeSource: null,
          timezone: null,
          validity: "unverifiable" as const,
        })),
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
  }

  await enrichPreparedAddresses(contacts);

  const detection = detectVCardSource(allParsed);

  return {
    contacts,
    detectedSource: detection.source,
    dialect: dialectOf(allParsed),
  };
}

/** Parses uploaded .vcf files and returns prepared contacts for the import preview. */
export async function parseVCardUpload(
  files: UploadFile[],
  defaultCountry: string | null = null,
): Promise<VCardPreparedContact[]> {
  const { contacts } = await parseVCardUploadResult(files, defaultCountry);
  return contacts;
}
