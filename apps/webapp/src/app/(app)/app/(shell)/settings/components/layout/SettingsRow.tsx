"use client";

import type { DocId } from "@bondery/helpers";
import { HelpButton } from "@bondery/mantine-next";
import { Group, Text } from "@mantine/core";
import { cn } from "cn";
import { type ReactNode, useId } from "react";
import classes from "./SettingsGroup.module.css";

const styles = {
  control: classes["control"] ?? "",
  setting: cn(classes["row"], classes["setting"]),
  text: classes["text"] ?? "",
};

interface SettingsRowProps {
  /** State beside the title, such as the plan name. */
  badge?: ReactNode;
  /** The one control of this setting. */
  children: ReactNode;
  /** Leave it out when the title says enough, as for Theme or Language. */
  description?: string;
  helpAriaLabel?: string;
  helpDoc?: DocId;
  helpLabel?: string;
  isDangerous?: boolean;
  /**
   * `field`: an input or a segmented control. `action`: one button. On a phone both span the row
   * below the text. `switch`: a small control that stays at the end of the row.
   */
  kind: "action" | "field" | "switch";
  title: string;
}

/** One setting: title, optional description, and one control. Use it inside `SettingsGroup`. */
export function SettingsRow({
  badge,
  children,
  description,
  helpAriaLabel,
  helpDoc,
  helpLabel,
  isDangerous = false,
  kind,
  title,
}: SettingsRowProps) {
  const titleId = useId();

  return (
    <div className={styles.setting} data-kind={kind}>
      <div className={styles.text}>
        <Group gap={4}>
          <Text c={isDangerous ? "red" : undefined} fw={500} id={titleId} size="sm">
            {title}
          </Text>
          {helpLabel ? (
            <HelpButton
              ariaLabel={helpAriaLabel}
              doc={helpDoc}
              label={helpLabel}
              variant="subtle"
            />
          ) : null}
          {badge}
        </Group>
        {description ? (
          <Text c="dimmed" size="xs">
            {description}
          </Text>
        ) : null}
      </div>
      <fieldset aria-labelledby={titleId} className={styles.control} data-kind={kind}>
        {children}
      </fieldset>
    </div>
  );
}
