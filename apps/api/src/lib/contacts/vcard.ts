/**
 * vCard Generation Utility
 * Generates vCard 4.0 formatted files from contact data
 */

import { type Contact, YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import { attachMedia, contactToVCard, serializeVCard } from "@bondery/vcard";

const D_D_D_PATTERN = /^(?<group1>\d{4})-(?<group2>\d{2})-(?<group3>\d{2})$/u;
const EIGHT_DIGIT_DATE_PATTERN = /^\d{8}$/u;

type VCardExportImportantDate = {
  type: "birthday" | "anniversary" | "nameday" | "graduation" | "other";
  date: string;
};

type VCardExportExtras = {
  importantDates?: VCardExportImportantDate[];
  categories?: string[];
  /** Stored avatar bytes. */
  photoJpeg?: Buffer | null;
};

/**
 * A vCard 4.0 date. A date without a year is `--MMDD`, so the placeholder year never leaves
 * Bondery as a real year (ADR 0042).
 */
function formatVCardDate(dateString: string | null | undefined): string | null {
  const basic = toBasicDate(dateString);
  const placeholder = String(YEARLESS_DATE_SENTINEL);
  return basic?.startsWith(placeholder) ? `--${basic.slice(placeholder.length)}` : basic;
}

function toBasicDate(dateString: string | null | undefined): string | null {
  if (!dateString) {
    return null;
  }

  const normalized = dateString.trim();
  const dashDateMatch = normalized.match(D_D_D_PATTERN);
  if (dashDateMatch) {
    return `${dashDateMatch[1]}${dashDateMatch[2]}${dashDateMatch[3]}`;
  }

  const compactDateMatch = normalized.match(EIGHT_DIGIT_DATE_PATTERN);
  if (compactDateMatch) {
    return normalized;
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const day = String(parsed.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function formatVCardTimestamp(dateString: string | null): string | null {
  if (!dateString) {
    return null;
  }
  try {
    const date = new Date(dateString);
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    const hours = String(date.getUTCHours()).padStart(2, "0");
    const minutes = String(date.getUTCMinutes()).padStart(2, "0");
    const seconds = String(date.getUTCSeconds()).padStart(2, "0");
    return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
  } catch {
    return null;
  }
}

export function generateVCard(contact: Contact, extras?: VCardExportExtras): string {
  let card = contactToVCard(contact);

  const birthdayDate = extras?.importantDates?.find((entry) => entry.type === "birthday")?.date;
  const anniversaryDate = extras?.importantDates?.find(
    (entry) => entry.type === "anniversary",
  )?.date;

  const bday = formatVCardDate(birthdayDate);
  const anniversary = formatVCardDate(anniversaryDate);

  const categories = Array.from(
    new Set((extras?.categories ?? []).map((value) => value.trim()).filter(Boolean)),
  );

  card = {
    ...card,
    anniversary: anniversary ? { value: anniversary, valueType: "date-and-or-time" } : undefined,
    birthday: bday ? { value: bday, valueType: "date-and-or-time" } : undefined,
    categories,
  };

  if (extras?.photoJpeg) {
    card = attachMedia(card, "PHOTO", { data: extras.photoJpeg, mediaType: "image/jpeg" });
  }

  const revision = formatVCardTimestamp(contact.updatedAt);
  if (revision) {
    card = {
      ...card,
      revision,
    };
  }

  return serializeVCard(card);
}
