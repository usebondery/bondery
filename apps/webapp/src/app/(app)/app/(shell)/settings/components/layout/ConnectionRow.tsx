"use client";

import { type ListRowAction, RowActionsMenu } from "@bondery/mantine-next";
import { Box, Text, ThemeIcon, Tooltip } from "@mantine/core";
import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import classes from "./SettingsGroup.module.css";

interface ConnectionRowProps {
  actions: ListRowAction[];
  /** Access level: at the end of the row, and below the text on a phone. */
  badge?: ReactElement;
  /** A button that must stay in view, such as Resume on a paused device. */
  control?: ReactNode;
  /** When it was last used, synced or connected. */
  detail: string;
  /** Mantine color of the detail. Use `orange` when the user must act. */
  detailColor?: string;
  detailTooltip?: string;
  /** A glyph shows black or white. A brand logo keeps its colors. */
  icon: ReactNode;
  iconTooltip?: string;
  /** Start of a key, below the detail. */
  keyStart?: string;
  name: string;
}

/** One passkey, API key, assistant or device in a `SettingsGroup`. The three dots hold its actions. */
export function ConnectionRow({
  actions,
  badge,
  control,
  detail,
  detailColor = "dimmed",
  detailTooltip,
  icon,
  iconTooltip,
  keyStart,
  name,
}: ConnectionRowProps) {
  const t = useSettingsPageTranslations("Connections");

  return (
    <div className={cn(classes["row"], classes["connection"])}>
      <Tooltip disabled={!iconTooltip} label={iconTooltip}>
        <ThemeIcon size={32} variant="plain">
          {icon}
        </ThemeIcon>
      </Tooltip>
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text fw={500} size="sm" style={{ overflowWrap: "anywhere" }}>
          {name}
        </Text>
        <Tooltip disabled={!detailTooltip} label={detailTooltip}>
          {/* "8 minutes ago" can become 9 between the server render and hydration. */}
          <Text c={detailColor} size="xs" suppressHydrationWarning w="fit-content">
            {detail}
          </Text>
        </Tooltip>
        {keyStart ? (
          <Text c="dimmed" ff="monospace" size="xs" style={{ overflowWrap: "anywhere" }}>
            {keyStart}
          </Text>
        ) : null}
        {badge ? (
          <Box hiddenFrom="sm" mt={6}>
            {badge}
          </Box>
        ) : null}
      </Box>
      {badge ? (
        <Box style={{ flexShrink: 0 }} visibleFrom="sm">
          {badge}
        </Box>
      ) : null}
      {control ? <div className={classes["connectionControl"]}>{control}</div> : null}
      <RowActionsMenu
        actionGroups={[actions]}
        label={t("ActionsLabel", { name })}
        sheetIcon={icon}
        title={name}
      />
    </div>
  );
}
