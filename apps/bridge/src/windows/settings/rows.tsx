import { detachPromise } from "@bondery/helpers/async";
import { ActionButton, type ActionButtonProps } from "@bondery/mantine-next/ActionButton";
import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { Box, CardSection, Divider, Switch, Tooltip, VisuallyHidden } from "@mantine/core";
import { type ReactElement, type ReactNode, useId } from "react";
import { useRowAction } from "../../lib/useRowAction";

/**
 * The rows of a settings card, each in its own section, with a line between them. Each row
 * needs a `key`. A `null` entry is left out.
 *
 * Call it, do not render it: Mantine's Card detects a CardSection only when it is a direct
 * child, and an array of sections stays direct.
 */
export function cardRows(rows: (ReactElement | null)[]): ReactNode[] {
  return rows
    .filter((row) => row !== null)
    .flatMap((row, index) => [
      index === 0 ? null : <Divider key={`${row.key}-line`} />,
      <CardSection inheritPadding key={row.key} py="md">
        {row}
      </CardSection>,
    ]);
}

export interface SwitchRowProps {
  checked: boolean;
  description: string;
  /** Why the switch is off limits and what to do next. Its text shows as a tooltip. */
  disabledReason?: string | null;
  icon: ReactNode;
  onChange: (next: boolean) => Promise<unknown>;
  reload: () => Promise<void>;
  title: string;
}

export function SwitchRow({
  checked,
  description,
  disabledReason = null,
  icon,
  onChange,
  reload,
  title,
}: SwitchRowProps) {
  const action = useRowAction(reload);
  const titleId = useId();
  const descriptionId = useId();
  const reasonId = useId();
  const off = disabledReason !== null;

  return (
    <SettingsRow
      control={
        <Tooltip disabled={!off} label={disabledReason}>
          <Box>
            <Switch
              aria-describedby={off ? `${descriptionId} ${reasonId}` : descriptionId}
              aria-disabled={off || undefined}
              aria-labelledby={titleId}
              checked={action.next ?? checked}
              disabled={action.busy}
              onChange={(event) => {
                if (off) {
                  return;
                }
                const next = event.currentTarget.checked;
                detachPromise(action.run(() => onChange(next), next));
              }}
              opacity={off ? "var(--disabled-opacity)" : undefined}
            />
            {off ? <VisuallyHidden id={reasonId}>{disabledReason}</VisuallyHidden> : null}
          </Box>
        </Tooltip>
      }
      description={description}
      descriptionId={descriptionId}
      icon={icon}
      title={title}
      titleId={titleId}
    />
  );
}

export interface ButtonRowProps {
  buttonProps?: Omit<ActionButtonProps, "children" | "onClick">;
  danger?: boolean;
  description?: ReactNode;
  icon?: ReactNode;
  label: string;
  leading?: ReactNode;
  /** A returned promise drives the loading state and the failure toast of the row. */
  onClick: () => Promise<unknown> | undefined;
  reload?: () => Promise<void>;
  title: ReactNode;
}

export function ButtonRow({
  buttonProps,
  danger = false,
  description,
  icon,
  label,
  leading,
  onClick,
  reload,
  title,
}: ButtonRowProps) {
  const action = useRowAction(reload);

  return (
    <SettingsRow
      control={
        <ActionButton
          size="xs"
          {...buttonProps}
          loading={action.busy || buttonProps?.loading === true}
          onClick={() => {
            const pending = onClick();
            if (pending !== undefined) {
              detachPromise(action.run(() => pending));
            }
          }}
        >
          {label}
        </ActionButton>
      }
      danger={danger}
      description={description}
      icon={icon}
      leading={leading}
      stackControl
      title={title}
    />
  );
}
