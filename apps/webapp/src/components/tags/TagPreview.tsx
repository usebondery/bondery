"use client";

import { Center, Paper } from "@mantine/core";
import { useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { TagPill } from "./TagPill";

/** The tag as it looks on a person. Without a name yet, it shows the placeholder of the name. */
export function TagPreview({ color, label }: { color: string; label: string }) {
  const t = useTagsSettingsTranslations();
  return (
    <Paper p="md" shadow="none" withBorder>
      <Center mih="3rem">
        <TagPill color={color} label={label.trim() || t("LabelPlaceholder")} size="md" />
      </Center>
    </Paper>
  );
}
