"use client";

import { useContactAddressTranslations } from "@/lib/i18n/generated/hooks";
import { ADDRESS_TYPE_OPTIONS } from "@/lib/platform/config";
import type { ContactTypePickerOption } from "./ContactTypePicker";

const TYPE_LABEL_KEYS = { home: "TypeHome", other: "TypeOther", work: "TypeWork" } as const;

/** Home, Work and Other with their emoji and translated name. */
export function useAddressTypeOptions(): (ContactTypePickerOption & { icon: string })[] {
  const t = useContactAddressTranslations();
  return ADDRESS_TYPE_OPTIONS.map(({ emoji, value }) => ({
    icon: emoji,
    label: t(TYPE_LABEL_KEYS[value]),
    value,
  }));
}
