import { detachPromise } from "@bondery/helpers/async";
import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { Button, type ButtonProps, CardSection, Divider, Switch } from "@mantine/core";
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
  disabled?: boolean;
  icon: ReactNode;
  onChange: (next: boolean) => Promise<unknown>;
  reload: () => Promise<void>;
  title: string;
}

export function SwitchRow({
  checked,
  description,
  disabled = false,
  icon,
  onChange,
  reload,
  title,
}: SwitchRowProps) {
  const action = useRowAction(reload);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <SettingsRow
      control={
        <Switch
          aria-describedby={descriptionId}
          aria-labelledby={titleId}
          checked={action.next ?? checked}
          disabled={action.busy ? true : disabled}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            detachPromise(action.run(() => onChange(next), next));
          }}
        />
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
  buttonProps?: ButtonProps;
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
        <Button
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
        </Button>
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
