"use client";

import { characterCountSection } from "@bondery/mantine-next";
import { GROUP_DESCRIPTION_MAX_LENGTH } from "@bondery/schemas";
import { TextInput, type TextInputProps } from "@mantine/core";
import { useGroupsPageTranslations } from "@/lib/i18n/generated/hooks";

/** Optional description field of the create and edit group forms. */
export function GroupDescriptionInput({ value, ...props }: TextInputProps & { value: string }) {
  const t = useGroupsPageTranslations();

  return (
    <TextInput
      label={t("DescriptionLabel")}
      maxLength={GROUP_DESCRIPTION_MAX_LENGTH}
      placeholder={t("DescriptionPlaceholder")}
      value={value}
      {...(value.length > 0
        ? characterCountSection(value.length, GROUP_DESCRIPTION_MAX_LENGTH)
        : {})}
      {...props}
    />
  );
}
