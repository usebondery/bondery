"use client";

import { Group, Skeleton, Text, ThemeIcon } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";

/** Title and description sit close: no margin between them and a short title line. */
const TITLE_LH = 1.35;
const TITLE_LINE_HEIGHT = `calc(var(--mantine-font-size-sm) * ${TITLE_LH})`;
const DESCRIPTION_LINE_HEIGHT = "calc(var(--mantine-font-size-xs) * var(--mantine-line-height-xs))";
const SKELETON_LINE = { alignItems: "center", display: "flex" } as const;

interface SettingsRowProps {
  control?: ReactNode;
  danger?: boolean;
  description?: ReactNode;
  /** Id of the description. Use it as `aria-describedby` on the control. */
  descriptionId?: string;
  /** An 18px icon, drawn in a 32px light ThemeIcon. Omit it for a row with no icon column. */
  icon?: ReactNode;
  /** Replaces the ThemeIcon, for example with an avatar. */
  leading?: ReactNode;
  loading?: boolean;
  /** Put the control below the text when the row is narrower than 400px. */
  stackControl?: boolean;
  title: ReactNode;
  /** Id of the title. Use it as `aria-labelledby` on the control. */
  titleId?: string;
}

function RowMedia({ danger, icon, leading, loading }: Partial<SettingsRowProps>): ReactNode {
  if (!(icon || leading)) {
    return null;
  }
  if (loading) {
    return <Skeleton circle height={32} style={{ flexShrink: 0 }} width={32} />;
  }
  if (leading) {
    return <div style={{ display: "flex", flexShrink: 0 }}>{leading}</div>;
  }
  return (
    <ThemeIcon color={danger ? "red" : undefined} radius="md" size={32} variant="light">
      {icon}
    </ThemeIcon>
  );
}

function RowText({
  danger,
  description,
  descriptionId,
  loading,
  title,
  titleId,
}: SettingsRowProps): ReactNode {
  // Each placeholder takes the height of the line it stands for, so loading does not jump.
  if (loading) {
    return (
      <>
        <div style={{ ...SKELETON_LINE, height: TITLE_LINE_HEIGHT }}>
          <Skeleton height={14} width="40%" />
        </div>
        <div style={{ ...SKELETON_LINE, height: DESCRIPTION_LINE_HEIGHT }}>
          <Skeleton height={12} width="70%" />
        </div>
      </>
    );
  }

  return (
    <>
      <Text c={danger ? "red" : undefined} fw={500} id={titleId} lh={TITLE_LH} size="sm">
        {title}
      </Text>
      {description ? (
        <Text c="dimmed" id={descriptionId} size="xs">
          {description}
        </Text>
      ) : null}
    </>
  );
}

/**
 * One row of a settings card: optional media, title over description, and a control.
 *
 * It draws the row content only. Put each row in
 * `<CardSection inheritPadding py="md">`, with a `Divider` between rows: Mantine's Card
 * identifies a CardSection only when it is its direct child.
 */
function SettingsRow(props: SettingsRowProps): ReactElement {
  const { control, icon, leading, loading, stackControl } = props;
  const hasMedia = Boolean(icon || leading);
  const hasControl = Boolean(control);
  let slot = control;
  if (hasControl && loading) {
    slot = <Skeleton height={30} width={72} />;
  }

  const row = (
    <Group
      align={hasMedia ? "center" : "flex-start"}
      aria-busy={loading ? true : undefined}
      className={stackControl ? "settingsRowStackBody" : undefined}
      justify="space-between"
      wrap="nowrap"
    >
      <RowMedia {...props} />
      <div style={{ flex: 1, minWidth: 0, overflowWrap: "break-word" }}>
        <RowText {...props} />
      </div>
      {hasControl ? (
        <div
          className={stackControl ? "settingsRowStackControl" : undefined}
          data-with-media={hasMedia ? true : undefined}
          style={{ display: "flex", flexShrink: 0 }}
        >
          {slot}
        </div>
      ) : null}
    </Group>
  );

  return stackControl ? <div className="settingsRowStack">{row}</div> : row;
}

export { SettingsRow, type SettingsRowProps };
