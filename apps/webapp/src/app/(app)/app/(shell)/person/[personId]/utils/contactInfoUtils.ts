import { CONTACT_LIMITS, type EmailEntry, type PhoneEntry } from "@bondery/schemas";

export const MAX_PHONE_ENTRIES = CONTACT_LIMITS.maxPhones;
export const MAX_EMAIL_ENTRIES = CONTACT_LIMITS.maxEmails;

/** The empty prefix stands for the default country of the user. */
export function createDraftPhone(): PhoneEntry {
  return {
    preferred: false,
    prefix: "",
    type: "mobile",
    value: "",
  };
}

export function createDraftEmail(): EmailEntry {
  return {
    preferred: false,
    type: "home",
    value: "",
  };
}
