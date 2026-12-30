"use client";

import { PersonAvatarGroup } from "@bondery/mantine-next";
import type { TagWithCount } from "@bondery/schemas";
import { ColorSwatch, Skeleton, Text, UnstyledButton } from "@mantine/core";
import { IconChevronRight } from "@tabler/icons-react";
import { cn } from "cn";
import { useGroupsPageTranslations, useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import groupClasses from "../layout/SettingsGroup.module.css";
import classes from "./TagRow.module.css";

const DOT_SIZE = 14;
const rowClassName = cn(groupClasses["row"], classes["tag"]);

/** One tag in a `SettingsGroup`: color, name, number of people and up to three faces. */
export function TagRow({ onClick, tag }: { onClick: () => void; tag: TagWithCount }) {
  const t = useTagsSettingsTranslations();
  const tGroups = useGroupsPageTranslations();
  const people = tag.previewContacts ?? [];

  return (
    <UnstyledButton aria-haspopup="dialog" className={rowClassName} onClick={onClick}>
      <ColorSwatch
        className={classes["dot"] ?? ""}
        color={nonEmpty(tag.color) ?? "var(--mantine-color-gray-5)"}
        component="span"
        size={DOT_SIZE}
        withShadow={false}
      />
      <Text className={classes["name"] ?? ""} fw={500} title={tag.label} truncate>
        {tag.label}
      </Text>
      <Text c="dimmed" className={classes["count"] ?? ""} size="sm">
        {tag.contactCount > 0
          ? tGroups("ContactCount", { count: tag.contactCount })
          : t("NoPeopleYet")}
      </Text>
      {/* The names of three people would only make the name of the button longer. */}
      <div aria-hidden className={classes["faces"]}>
        {people.length > 0 ? <PersonAvatarGroup people={people} size="sm" /> : null}
      </div>
      <IconChevronRight aria-hidden className={classes["chevron"]} size={18} />
    </UnstyledButton>
  );
}

/** Same grid as `TagRow`, so nothing moves when the tags arrive. */
export function TagRowSkeleton() {
  return (
    <div aria-hidden className={rowClassName}>
      <Skeleton circle className={classes["dot"] ?? ""} height={DOT_SIZE} />
      <Skeleton className={classes["name"] ?? ""} height={14} width="8rem" />
      <Skeleton className={classes["count"] ?? ""} height={12} width="4rem" />
    </div>
  );
}
