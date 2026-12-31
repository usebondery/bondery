"use client";

import { formatContactName } from "@bondery/helpers/contact";
import { PersonAvatarGroup, RowActionsMenu } from "@bondery/mantine-next";
import type { TagWithCount } from "@bondery/schemas";
import { ColorSwatch, Skeleton, Text, VisuallyHidden } from "@mantine/core";
import { IconEdit, IconTrash } from "@tabler/icons-react";
import { cn } from "cn";
import {
  useCommonTranslations,
  useGroupsPageTranslations,
  useSettingsPageTranslations,
  useTagsSettingsTranslations,
} from "@/lib/i18n/generated/hooks";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import groupClasses from "../layout/SettingsGroup.module.css";
import classes from "./TagRow.module.css";

const DOT_SIZE = 14;
const rowClassName = cn(groupClasses["row"], classes["tag"]);

/** One tag in a `SettingsGroup`: color, name, number of people, up to three faces and a menu. */
export function TagRow({
  onDelete,
  onEdit,
  tag,
}: {
  onDelete: () => void;
  onEdit: () => void;
  tag: TagWithCount;
}) {
  const t = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const tConnections = useSettingsPageTranslations("Connections");
  const tGroups = useGroupsPageTranslations();
  const people = tag.previewContacts ?? [];
  const dot = (
    <ColorSwatch
      className={classes["dot"] ?? ""}
      color={nonEmpty(tag.color) ?? "var(--mantine-color-gray-5)"}
      component="span"
      size={DOT_SIZE}
      withShadow={false}
    />
  );

  return (
    <div className={rowClassName}>
      {dot}
      <Text className={classes["name"] ?? ""} fw={500} title={tag.label} truncate>
        {tag.label}
      </Text>
      <Text c="dimmed" className={classes["count"] ?? ""} size="sm">
        {tag.contactCount > 0
          ? tGroups("ContactCount", { count: tag.contactCount })
          : t("NoPeopleYet")}
      </Text>
      <div className={classes["faces"]}>
        {people.length > 0 ? (
          <>
            {/* The avatars have no text alternative, so a screen reader gets the names. */}
            <VisuallyHidden>{people.map(formatContactName).join(", ")}</VisuallyHidden>
            <div aria-hidden>
              <PersonAvatarGroup people={people} size="sm" />
            </div>
          </>
        ) : null}
      </div>
      <div className={classes["menu"]}>
        <RowActionsMenu
          actionGroups={[
            [
              {
                icon: <IconEdit size={16} />,
                key: "edit",
                label: tGroups("Edit"),
                onClick: onEdit,
              },
              {
                color: "red",
                icon: <IconTrash size={16} />,
                key: "delete",
                label: tCommon("actions.delete"),
                onClick: onDelete,
              },
            ],
          ]}
          label={tConnections("ActionsLabel", { name: tag.label })}
          sheetIcon={dot}
          title={tag.label}
        />
      </div>
    </div>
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
