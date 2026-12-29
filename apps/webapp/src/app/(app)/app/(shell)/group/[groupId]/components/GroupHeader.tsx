"use client";

import { ActionIconButton } from "@bondery/mantine-next";
import type { Group as GroupRecord } from "@bondery/schemas";
import { Box, Group, Text, Title } from "@mantine/core";
import { IconArrowLeft, IconUsersGroup } from "@tabler/icons-react";
import type { CSSProperties } from "react";
import { type PageHeaderAction, PageHeaderActionButton } from "@/components/shell/PageHeaderAction";
import {
  PageItemActionBar,
  type PageItemActions,
  PageItemMenu,
} from "@/components/shell/PageItemActions";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import classes from "./GroupHeader.module.css";

interface GroupHeaderProps {
  group: Pick<GroupRecord, "color" | "description" | "emoji" | "label">;
  itemActions: PageItemActions;
  onBack: () => void;
  /** Desktop button. A phone shows the same action in the floating bar, from `itemActions`. */
  primaryAction: PageHeaderAction;
}

/** Title of the group page, tinted with the group color. It replaces `PageHeader` there. */
export function GroupHeader({ group, itemActions, onBack, primaryAction }: GroupHeaderProps) {
  const tCommon = useCommonTranslations();
  const tint = {
    "--group-header-color": nonEmpty(group.color) ?? "var(--mantine-color-gray-5)",
  } as CSSProperties;

  return (
    <Box className={classes["header"]} component="header" style={tint}>
      <ActionIconButton
        aria-label={tCommon("a11y.back")}
        className={classes["back"]}
        icon={<IconArrowLeft />}
        onClick={onBack}
        size="xl"
        variant="default"
      />
      <span aria-hidden className={classes["emoji"]}>
        {nonEmpty(group.emoji) ?? "👥"}
      </span>
      <div className={classes["text"]}>
        <Title className={classes["title"]} lineClamp={2} order={1}>
          {group.label}
        </Title>
        {nonEmpty(group.description) ? (
          <Text className={classes["description"]}>{group.description}</Text>
        ) : null}
      </div>
      <Group className={classes["actions"]} gap="sm" visibleFrom="sm" wrap="nowrap">
        <PageHeaderActionButton action={primaryAction} />
        <PageItemMenu {...itemActions} />
      </Group>
      <PageItemActionBar icon={IconUsersGroup} {...itemActions} />
    </Box>
  );
}
