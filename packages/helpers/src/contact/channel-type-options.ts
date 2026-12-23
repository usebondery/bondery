import type { ContactAddressType, ContactType, PhoneType } from "@bondery/schemas";

export type ContactChannelTypeOption = {
  value: ContactType;
  emoji: string;
};

export type ContactPhoneTypeOption = {
  value: PhoneType;
  emoji: string;
};

export type ContactAddressTypeOption = {
  value: ContactAddressType;
  emoji: string;
};

export const CONTACT_PHONE_TYPE_OPTIONS: readonly ContactPhoneTypeOption[] = [
  { emoji: "📱", value: "mobile" },
  { emoji: "🏠", value: "home" },
  { emoji: "💼", value: "work" },
] as const;

export const CONTACT_CHANNEL_TYPE_OPTIONS: readonly ContactChannelTypeOption[] = [
  { emoji: "🏠", value: "home" },
  { emoji: "💼", value: "work" },
] as const;

export const CONTACT_ADDRESS_TYPE_OPTIONS: readonly ContactAddressTypeOption[] = [
  { emoji: "🏠", value: "home" },
  { emoji: "💼", value: "work" },
  { emoji: "📍", value: "other" },
] as const;

export function getContactChannelTypeEmoji(type: ContactType | PhoneType): string {
  return (
    CONTACT_PHONE_TYPE_OPTIONS.find((option) => option.value === type)?.emoji ??
    CONTACT_CHANNEL_TYPE_OPTIONS.find((option) => option.value === type)?.emoji ??
    "🏠"
  );
}

export function getContactAddressTypeEmoji(type: ContactAddressType): string {
  return CONTACT_ADDRESS_TYPE_OPTIONS.find((option) => option.value === type)?.emoji ?? "📍";
}
