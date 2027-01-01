import type { EmailEntry, PhoneEntry } from "@bondery/schemas";
import { generateUuid } from "../../lib/sync/ids";

export const MAX_CONTACT_CHANNELS = 5;

export function createDraftPhone(preferred = false): PhoneEntry {
  return {
    id: generateUuid(),
    preferred,
    prefix: "+1",
    type: "mobile",
    value: "",
  };
}

export function createDraftEmail(preferred = false): EmailEntry {
  return {
    id: generateUuid(),
    preferred,
    type: "home",
    value: "",
  };
}

export function normalizePhonesForSave(phones: PhoneEntry[]): PhoneEntry[] {
  const phonesToSave = phones
    .filter((phone) => phone.value.trim() !== "")
    .map((phone) => ({
      id: phone.id,
      preferred: phone.preferred === true,
      prefix: phone.prefix?.trim() || "+1",
      type: phone.type,
      value: phone.value.trim(),
    }));

  const [firstPhone] = phonesToSave;
  if (firstPhone && phonesToSave.every((phone) => !phone.preferred)) {
    phonesToSave[0] = { ...firstPhone, preferred: true };
  }

  return phonesToSave;
}

export function normalizeEmailsForSave(emails: EmailEntry[]): EmailEntry[] {
  const emailsToSave = emails
    .filter((email) => email.value.trim() !== "")
    .map((email) => ({
      id: email.id,
      preferred: email.preferred === true,
      type: email.type === "work" ? ("work" as const) : ("home" as const),
      value: email.value.trim(),
    }));

  const [firstEmail] = emailsToSave;
  if (firstEmail && emailsToSave.every((email) => !email.preferred)) {
    emailsToSave[0] = { ...firstEmail, preferred: true };
  }

  return emailsToSave;
}

export function applyPreferredPhone(phones: PhoneEntry[], preferredIndex: number): PhoneEntry[] {
  return phones.map((phone, index) => ({
    ...phone,
    preferred: index === preferredIndex,
  }));
}

export function applyPreferredEmail(emails: EmailEntry[], preferredIndex: number): EmailEntry[] {
  return emails.map((email, index) => ({
    ...email,
    preferred: index === preferredIndex,
  }));
}
