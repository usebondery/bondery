"use client";

import { Combobox, Group, Stack, Text, Tooltip } from "@mantine/core";
import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";

function flagIconClass(code: string): string {
  return `fi-${code}`;
}

export function selectedComboboxOptionStyle(isSelected: boolean): CSSProperties | undefined {
  if (!isSelected) {
    return undefined;
  }

  return {
    backgroundColor: "var(--mantine-color-branding-primary-filled)",
    color: "white",
  };
}

/**
 * The picker fills every active row with the primary color, so text inside the
 * row must turn white in the same states. That is handled in
 * `SearchableComboboxPicker.module.css`, because the active state lives in the
 * combobox store and surfaces only as `data-combobox-active`.
 */

export type SearchableComboboxTextVariant = "default" | "selected";

export type SearchableComboboxItemTextProps = {
  main: ReactNode;
  supporting?: ReactNode;
  truncate?: boolean;
  variant?: SearchableComboboxTextVariant;
};

export function SearchableComboboxItemText({
  main,
  supporting,
  truncate = false,
  variant = "default",
}: SearchableComboboxItemTextProps) {
  const hasSupporting = supporting !== undefined && supporting !== null && supporting !== "";

  return (
    <Text
      component="span"
      fw={400}
      size="sm"
      style={truncate ? { flex: 1, minWidth: 0, overflow: "hidden" } : undefined}
      truncate={truncate}
    >
      {main}
      {hasSupporting ? (
        <>
          {" "}
          <Text
            c={variant === "selected" ? undefined : "dimmed"}
            component="span"
            data-muted="true"
            fw={400}
            opacity={variant === "selected" ? 0.85 : undefined}
            size="xs"
            style={variant === "selected" ? { color: "inherit" } : undefined}
          >
            ({supporting})
          </Text>
        </>
      ) : null}
    </Text>
  );
}

export type SearchableComboboxPickerItemProps = {
  description?: ReactNode;
  disabled?: boolean;
  disabledTooltip?: string;
  flag?: string;
  icon?: ReactNode;
  isSelected?: boolean;
  main: ReactNode;
  supporting?: ReactNode;
  trailing?: ReactNode;
  value: string;
};

export function SearchableComboboxPickerOption({
  description,
  disabled = false,
  disabledTooltip,
  flag,
  icon,
  isSelected = false,
  main,
  supporting,
  trailing,
  value,
}: SearchableComboboxPickerItemProps) {
  const row = (
    <Group gap="xs" justify="space-between" w="100%" wrap="nowrap">
      <Group gap="xs" style={{ flex: 1, minWidth: 0 }} wrap="nowrap">
        {icon ? <span style={{ display: "flex", flexShrink: 0 }}>{icon}</span> : null}
        {flag ? (
          <span className={cn("fi", flagIconClass(flag))} style={{ flexShrink: 0, width: 20 }} />
        ) : null}
        <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
          <SearchableComboboxItemText
            main={main}
            supporting={supporting}
            truncate
            variant={isSelected ? "selected" : "default"}
          />
          {description ? (
            <Text
              c="dimmed"
              component="span"
              data-muted="true"
              lineClamp={2}
              size="xs"
              style={{ display: "block" }}
            >
              {description}
            </Text>
          ) : null}
        </Stack>
      </Group>
      {trailing ? (
        <Text
          c={isSelected ? undefined : "dimmed"}
          component="span"
          data-muted={isSelected ? undefined : "true"}
          fw={400}
          opacity={isSelected ? 0.85 : undefined}
          size="xs"
          style={
            isSelected ? ({ color: "inherit", flexShrink: 0 } as CSSProperties) : { flexShrink: 0 }
          }
        >
          {trailing}
        </Text>
      ) : null}
    </Group>
  );

  const optionProps = {
    disabled,
    style: selectedComboboxOptionStyle(isSelected),
    value,
  };

  if (disabledTooltip) {
    return (
      <Combobox.Option {...optionProps}>
        <Tooltip label={disabledTooltip}>{row}</Tooltip>
      </Combobox.Option>
    );
  }

  return <Combobox.Option {...optionProps}>{row}</Combobox.Option>;
}

export type SearchableComboboxTargetItemProps = {
  flag?: string;
  icon?: ReactNode;
  main: ReactNode;
  supporting?: ReactNode;
  trailing?: ReactNode;
};

export function SearchableComboboxTargetItem({
  flag,
  icon,
  main,
  supporting,
  trailing,
}: SearchableComboboxTargetItemProps) {
  return (
    <Group
      gap="xs"
      justify="space-between"
      style={{ flex: 1, minWidth: 0, overflow: "hidden" }}
      wrap="nowrap"
    >
      <Group gap="xs" style={{ flex: 1, minWidth: 0 }} wrap="nowrap">
        {icon ? <span style={{ display: "flex", flexShrink: 0 }}>{icon}</span> : null}
        {flag ? <span className={cn("fi", flagIconClass(flag))} style={{ flexShrink: 0 }} /> : null}
        <SearchableComboboxItemText
          main={main}
          supporting={supporting}
          truncate
          variant="default"
        />
      </Group>
      {trailing ? (
        <Text c="dimmed" component="span" fw={400} size="xs" style={{ flexShrink: 0 }}>
          {trailing}
        </Text>
      ) : null}
    </Group>
  );
}
