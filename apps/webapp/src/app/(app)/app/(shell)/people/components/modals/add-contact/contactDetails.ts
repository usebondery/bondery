import {
  type ContactSocialFieldKey,
  detectSocialLinkField,
  processContactSocialFieldValue,
} from "@bondery/helpers";
import { normalizePhoneParts, parsePhoneNumber } from "@bondery/helpers/phone";
import {
  CONTACT_LIMITS,
  type CreateContactInput,
  type EmailEntry,
  emailEntryInputSchema,
  type PhoneEntry,
} from "@bondery/schemas";

interface ContactDetailBase {
  id: string;
  value: string;
}

/** An empty `prefix` stands for the default country of the user. */
interface PhoneDetail extends ContactDetailBase {
  kind: "phone";
  prefix: string;
}

interface EmailDetail extends ContactDetailBase {
  kind: "email";
}

/** Order of the networks in the picker. The first free one is the start value of a new link. */
const NETWORKS: readonly ContactSocialFieldKey[] = [
  "linkedin",
  "instagram",
  "facebook",
  "whatsapp",
  "signal",
  "website",
];

/** A person has one value per network, so the number of links equals the number of networks. */
const MAX_BY_KIND: Record<ContactDetailKind, number> = {
  email: CONTACT_LIMITS.maxEmails,
  link: NETWORKS.length,
  phone: CONTACT_LIMITS.maxPhones,
};

let lastDetailId = 0;

function resolveDetail(detail: ContactDetail): ContactDetail {
  return detail.kind === "link" ? resolveLink(detail) : detail;
}

function readPhone(detail: { prefix: string; value: string }, defaultPrefix: string) {
  const phone = normalizePhoneParts(detail.prefix || defaultPrefix, detail.value, {
    allowBareInternational: false,
  });
  return "error" in phone ? null : { prefix: phone.prefix, value: phone.value };
}

function getLinkError(link: LinkDetail, defaultPrefix: string): ContactDetailError | null {
  if (isPhoneNetwork(link.network)) {
    return readPhone(link, defaultPrefix) ? null : "phone";
  }
  return processContactSocialFieldValue(link.network, link.value).error ? "website" : null;
}

/** Order of the networks in the picker. */
export const LINK_NETWORKS = NETWORKS;

export interface LinkDetail extends ContactDetailBase {
  kind: "link";
  network: ContactSocialFieldKey;
  /** Used by the networks that take a phone number. */
  prefix: string;
}

export type ContactDetail = PhoneDetail | EmailDetail | LinkDetail;
export type ContactDetailKind = ContactDetail["kind"];
export type ContactDetailError = "email" | "linkTaken" | "phone" | "website";

export function isPhoneNetwork(network: ContactSocialFieldKey): network is "signal" | "whatsapp" {
  return network === "signal" || network === "whatsapp";
}

/** Networks that the other links already use. */
export function getUsedNetworks(
  details: ContactDetail[],
  exceptId?: string,
): Set<ContactSocialFieldKey> {
  return new Set(
    details.flatMap((detail) =>
      detail.kind === "link" && detail.id !== exceptId ? [detail.network] : [],
    ),
  );
}

export function canAddDetail(details: ContactDetail[], kind: ContactDetailKind): boolean {
  return details.filter((detail) => detail.kind === kind).length < MAX_BY_KIND[kind];
}

export function createDetail(
  kind: ContactDetailKind,
  details: ContactDetail[],
  value = "",
): ContactDetail {
  lastDetailId += 1;
  const base = { id: `contact-detail-${lastDetailId}`, value };
  if (kind === "email") {
    return { ...base, kind };
  }
  if (kind === "phone") {
    return { ...base, kind, prefix: "" };
  }
  const used = getUsedNetworks(details);
  const network = LINK_NETWORKS.find((candidate) => !used.has(candidate)) ?? "website";
  return { ...base, kind, network, prefix: "" };
}

/** Changes the network by hand. A number and a username have nothing in common, so the value goes. */
export function switchNetwork(link: LinkDetail, network: ContactSocialFieldKey): LinkDetail {
  const keepsValue = isPhoneNetwork(link.network) === isPhoneNetwork(network);
  return { ...link, network, value: keepsValue ? link.value : "" };
}

/**
 * Reads a pasted or typed link. The network follows the link, and only the username or the number
 * stays. Returns the same object when there is nothing to change.
 */
export function resolveLink(link: LinkDetail, raw = link.value): LinkDetail {
  const network = detectSocialLinkField(raw);
  if (!network) {
    return raw === link.value ? link : { ...link, value: raw };
  }
  const { value } = processContactSocialFieldValue(network, raw);
  if (!isPhoneNetwork(network)) {
    return { ...link, network, value: value || raw.trim() };
  }
  const phone = parsePhoneNumber(value);
  return phone
    ? { ...link, network, prefix: phone.dialCode, value: phone.number }
    : { ...link, network, value: "" };
}

/** What is wrong with a detail, or `null`. An empty field is never wrong, because it is ignored. */
export function getDetailError(
  detail: ContactDetail,
  details: ContactDetail[],
  defaultPrefix: string,
): ContactDetailError | null {
  if (!detail.value.trim()) {
    return null;
  }
  if (detail.kind === "email") {
    return emailEntryInputSchema.shape.value.safeParse(detail.value.trim()).success
      ? null
      : "email";
  }
  if (detail.kind === "phone") {
    return readPhone(detail, defaultPrefix) ? null : "phone";
  }
  const link = resolveLink(detail);
  const isTaken = details.some(
    (other) =>
      other.kind === "link" &&
      other.id !== link.id &&
      other.value.trim() !== "" &&
      resolveLink(other).network === link.network,
  );
  return isTaken ? "linkTaken" : getLinkError(link, defaultPrefix);
}

/** The filled-in details as fields of the create request. */
export function toContactFields(
  details: ContactDetail[],
  defaultPrefix: string,
): Partial<CreateContactInput> {
  const fields: Partial<CreateContactInput> = {};
  const phones: PhoneEntry[] = [];
  const emails: EmailEntry[] = [];

  for (const entered of details) {
    const detail = resolveDetail(entered);
    if (!detail.value.trim()) {
      continue;
    }
    if (detail.kind === "email") {
      emails.push({ preferred: emails.length === 0, type: "home", value: detail.value.trim() });
      continue;
    }
    if (detail.kind === "link" && !isPhoneNetwork(detail.network)) {
      fields[detail.network] = processContactSocialFieldValue(detail.network, detail.value).value;
      continue;
    }
    const phone = readPhone(detail, defaultPrefix);
    if (phone && detail.kind === "link") {
      fields[detail.network] = phone.prefix + phone.value;
    } else if (phone) {
      phones.push({ ...phone, preferred: phones.length === 0, type: "mobile" });
    }
  }

  return {
    ...fields,
    ...(phones.length > 0 ? { phones } : {}),
    ...(emails.length > 0 ? { emails } : {}),
  };
}
