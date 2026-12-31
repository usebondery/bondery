"use client";

import { Group, Radio, Stack, Text } from "@mantine/core";
import classes from "./AccessLevelChoice.module.css";

const styles = {
  card: classes["card"] ?? "",
  hiddenLabel: classes["hiddenLabel"] ?? "",
};

type AccessLevelOption<Value extends string> = {
  description: string;
  isDisabled?: boolean;
  label: string;
  value: Value;
};

type AccessLevelChoiceProps<Value extends string> = {
  /** Keeps the group name for screen readers only. */
  isLabelHidden?: boolean;
  label: string;
  onChange: (value: Value) => void;
  options: readonly AccessLevelOption<Value>[];
  /** Each card gets the test id `<prefix>-<value>`. */
  testIdPrefix: string;
  value: Value;
};

/** Access levels as cards, so that the person sees what each one allows. */
export function AccessLevelChoice<Value extends string>({
  isLabelHidden = false,
  label,
  onChange,
  options,
  testIdPrefix,
  value,
}: AccessLevelChoiceProps<Value>) {
  return (
    <Radio.Group
      classNames={isLabelHidden ? { label: styles.hiddenLabel } : undefined}
      label={label}
      onChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen) {
          onChange(chosen.value);
        }
      }}
      value={value}
    >
      <Stack gap="xs">
        {options.map((option) => (
          <Radio.Card
            className={styles.card}
            data-testid={`${testIdPrefix}-${option.value}`}
            disabled={option.isDisabled}
            key={option.value}
            radius="md"
            // A radio group is one tab stop. The arrow keys move between the cards.
            tabIndex={option.value === value ? 0 : -1}
            value={option.value}
          >
            <Group align="flex-start" gap="sm" wrap="nowrap">
              <Radio.Indicator color="branding-primary" disabled={option.isDisabled} />
              <div>
                <Text fw={600} size="sm">
                  {option.label}
                </Text>
                <Text c="dimmed" size="xs">
                  {option.description}
                </Text>
              </div>
            </Group>
          </Radio.Card>
        ))}
      </Stack>
    </Radio.Group>
  );
}

export type { AccessLevelOption };
