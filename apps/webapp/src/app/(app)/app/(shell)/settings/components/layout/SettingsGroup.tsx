"use client";

import { Box, Group, Paper, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./SettingsGroup.module.css";

const styles = {
  action: classes["action"] ?? "",
  card: classes["card"] ?? "",
  heading: classes["heading"] ?? "",
  row: classes["row"] ?? "",
};

interface SettingsGroupProps {
  /** The one button of the group, such as "Add passkey". It sits at the end of the heading, and below it on a phone. */
  action?: ReactNode;
  /** `SettingsRow` and `SettingsBlock` elements, or tiles with `isPlain`. */
  children: ReactNode;
  description?: string;
  /** Help button beside the title. */
  help?: ReactNode;
  /** Target of a hash link. */
  id?: string;
  /** The children are cards already, such as import tiles, so the group adds no card. */
  isPlain?: boolean;
  /** Leave it out when the page title says the same. The description and the action still show. */
  title?: string;
}

/** Related settings: an optional title above one card whose rows join each other. */
export function SettingsGroup({
  action,
  children,
  description,
  help,
  id,
  isPlain = false,
  title,
}: SettingsGroupProps) {
  return (
    <Box component="section" id={id} style={{ scrollMarginTop: "var(--mantine-spacing-md)" }}>
      {title || description || action ? (
        <div className={styles.heading}>
          <div>
            {title ? (
              <Group gap={4}>
                <Title fw={600} order={2} size="sm">
                  {title}
                </Title>
                {help}
              </Group>
            ) : null}
            {description ? (
              <Text c="dimmed" size={title ? "xs" : "sm"}>
                {description}
              </Text>
            ) : null}
          </div>
          {action ? <div className={styles.action}>{action}</div> : null}
        </div>
      ) : null}
      {isPlain ? (
        children
      ) : (
        <Paper className={styles.card} radius="md" shadow="sm" withBorder>
          {children}
        </Paper>
      )}
    </Box>
  );
}

/** A row of a `SettingsGroup` with free content, such as tags or a usage meter. */
export function SettingsBlock({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
