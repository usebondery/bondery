"use client";

import { Box, Paper, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./SettingsGroup.module.css";

const styles = {
  card: classes["card"] ?? "",
  heading: classes["heading"] ?? "",
  row: classes["row"] ?? "",
};

interface SettingsGroupProps {
  /** `SettingsRow` and `SettingsBlock` elements, or tiles with `isPlain`. */
  children: ReactNode;
  description?: string;
  /** Target of a hash link. */
  id?: string;
  /** The children are cards already, such as import tiles, so the group adds no card. */
  isPlain?: boolean;
  title?: string;
}

/** Related settings: an optional title above one card whose rows join each other. */
export function SettingsGroup({
  children,
  description,
  id,
  isPlain = false,
  title,
}: SettingsGroupProps) {
  return (
    <Box component="section" id={id} style={{ scrollMarginTop: "var(--mantine-spacing-md)" }}>
      {title ? (
        <div className={styles.heading}>
          <Title fw={600} order={2} size="sm">
            {title}
          </Title>
          {description ? (
            <Text c="dimmed" size="xs">
              {description}
            </Text>
          ) : null}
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
