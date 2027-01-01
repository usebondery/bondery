import type { PrismaClient } from "@bondery/db";
import { isValidUuid } from "@bondery/helpers/ids";
import { normalizePhoneParts } from "@bondery/helpers/phone";
import type { ChannelType, EmailEntry, PhoneEntry, PhoneType } from "@bondery/schemas";
import type { ContactWithId } from "../data/select-fragments.js";
import type { SyncedWrite } from "../sync/synced-write.js";
import { type ContactListStore, saveContactList } from "./save-contact-list.js";

type PersonChannelRows = {
  phones: PhoneEntry[];
  emails: EmailEntry[];
};

/** Email types: anything other than "work" falls back to "home". */
function normalizeContactType(value: unknown): ChannelType {
  return value === "work" ? "work" : "home";
}

/** Phone types: unknown values fall back to "home", matching the email fallback. */
function normalizePhoneType(value: unknown): PhoneType {
  return value === "mobile" || value === "work" ? value : "home";
}

/** The id of an entry in an API payload. `label` names the entry in the error message. */
function parseEntryId(item: object, label: string): string {
  const id = (item as Record<string, unknown>)["id"];
  if (typeof id !== "string" || !isValidUuid(id)) {
    throw new Error(`${label}.id must be a UUID`);
  }
  return id.toLowerCase();
}

/**
 * Parses and validates contact phone entries from API input payload.
 */
function parsePhoneEntries(input: unknown, defaultCountry: string | null = null): PhoneEntry[] {
  if (!Array.isArray(input)) {
    throw new Error("phones must be an array");
  }

  return input.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`phones[${index}] must be an object`);
    }

    const maybePrefix = (item as Record<string, unknown>)["prefix"];
    const maybeValue = (item as Record<string, unknown>)["value"];

    if (typeof maybePrefix !== "string" || maybePrefix.trim().length === 0) {
      throw new Error(`phones[${index}].prefix is required`);
    }

    if (typeof maybeValue !== "string" || maybeValue.trim().length === 0) {
      throw new Error(`phones[${index}].value is required`);
    }

    const normalized = normalizePhoneParts(maybePrefix.trim(), maybeValue.trim(), {
      defaultCountry,
    });

    if ("error" in normalized) {
      throw new Error(`phones[${index}].value is invalid`);
    }

    return {
      id: parseEntryId(item, `phones[${index}]`),
      preferred: (item as Record<string, unknown>)["preferred"] === true,
      prefix: normalized.prefix,
      type: normalizePhoneType((item as Record<string, unknown>)["type"]),
      value: normalized.value,
    };
  });
}

/**
 * Parses and validates contact email entries from API input payload.
 */
function parseEmailEntries(input: unknown): EmailEntry[] {
  if (!Array.isArray(input)) {
    throw new Error("emails must be an array");
  }

  return input.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`emails[${index}] must be an object`);
    }

    const maybeValue = (item as Record<string, unknown>)["value"];
    if (typeof maybeValue !== "string" || maybeValue.trim().length === 0) {
      throw new Error(`emails[${index}].value is required`);
    }

    return {
      id: parseEntryId(item, `emails[${index}]`),
      preferred: (item as Record<string, unknown>)["preferred"] === true,
      type: normalizeContactType((item as Record<string, unknown>)["type"]),
      value: maybeValue.trim(),
    };
  });
}

/**
 * Loads normalized phone and email rows for people and merges them into contact-shaped objects.
 */
async function attachContactChannels<T extends ContactWithId>(
  db: PrismaClient,
  userId: string,
  contacts: T[],
): Promise<Array<T & PersonChannelRows>> {
  if (contacts.length === 0) {
    return [];
  }

  const personIds = contacts.map((contact) => contact.id);

  const [phoneRows, emailRows] = await Promise.all([
    db.peoplePhone.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, personId: true, preferred: true, prefix: true, type: true, value: true },
      where: { personId: { in: personIds }, userId },
    }),
    db.peopleEmail.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, personId: true, preferred: true, type: true, value: true },
      where: { personId: { in: personIds }, userId },
    }),
  ]);

  const map = new Map<string, PersonChannelRows>();

  for (const contact of contacts) {
    map.set(contact.id, { emails: [], phones: [] });
  }

  for (const row of phoneRows) {
    const bucket = map.get(row.personId);
    if (!bucket) {
      continue;
    }
    bucket.phones.push({
      id: row.id,
      preferred: row.preferred,
      prefix: row.prefix,
      type: normalizePhoneType(row.type),
      value: row.value,
    });
  }

  for (const row of emailRows) {
    const bucket = map.get(row.personId);
    if (!bucket) {
      continue;
    }
    bucket.emails.push({
      id: row.id,
      preferred: row.preferred,
      type: normalizeContactType(row.type),
      value: row.value,
    });
  }

  return contacts.map((contact) => {
    const channels = map.get(contact.id) ?? { emails: [], phones: [] };
    return {
      ...contact,
      emails: channels.emails,
      phones: channels.phones,
    };
  });
}

/** A stored row. Its type is free text in the database. */
type StoredEntry<Entry> = Omit<Entry, "type"> & { sortOrder: number; type: string };

const phoneStore: ContactListStore<StoredEntry<PhoneEntry>> = {
  insert: (db, owner, rows) =>
    db.peoplePhone.createMany({ data: rows.map((row) => ({ ...row, ...owner })) }),
  load: (db, owner) =>
    db.peoplePhone.findMany({
      select: { id: true, preferred: true, prefix: true, sortOrder: true, type: true, value: true },
      where: owner,
    }),
  remove: (db, owner, ids) => db.peoplePhone.deleteMany({ where: { ...owner, id: { in: ids } } }),
  table: "people_phones",
  update: (db, owner, { id, ...data }) =>
    db.peoplePhone.updateMany({ data, where: { ...owner, id } }),
};

const emailStore: ContactListStore<StoredEntry<EmailEntry>> = {
  insert: (db, owner, rows) =>
    db.peopleEmail.createMany({ data: rows.map((row) => ({ ...row, ...owner })) }),
  load: (db, owner) =>
    db.peopleEmail.findMany({
      select: { id: true, preferred: true, sortOrder: true, type: true, value: true },
      where: owner,
    }),
  remove: (db, owner, ids) => db.peopleEmail.deleteMany({ where: { ...owner, id: { in: ids } } }),
  table: "people_emails",
  update: (db, owner, { id, ...data }) =>
    db.peopleEmail.updateMany({ data, where: { ...owner, id } }),
};

/** Saves the phone numbers of a contact in the given order. See `saveContactList`. */
async function saveContactPhones(
  sw: SyncedWrite,
  personId: string,
  phones: PhoneEntry[],
): Promise<void> {
  const rows = phones.map(({ id, preferred, prefix, type, value }, sortOrder) => ({
    id,
    preferred,
    prefix,
    sortOrder,
    type,
    value,
  }));
  await saveContactList(sw, phoneStore, personId, rows);
}

/** Saves the email addresses of a contact in the given order. See `saveContactList`. */
async function saveContactEmails(
  sw: SyncedWrite,
  personId: string,
  emails: EmailEntry[],
): Promise<void> {
  const rows = emails.map(({ id, preferred, type, value }, sortOrder) => ({
    id,
    preferred,
    sortOrder,
    type,
    value,
  }));
  await saveContactList(sw, emailStore, personId, rows);
}

export {
  attachContactChannels,
  normalizeContactType,
  normalizePhoneType,
  parseEmailEntries,
  parseEntryId,
  parsePhoneEntries,
  saveContactEmails,
  saveContactPhones,
};
