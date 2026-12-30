"use client";

import { Group, Radio, Stack, Text } from "@mantine/core";
import type { McpAccessLevel } from "@/lib/auth/mcp-access";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import classes from "./McpAccessChoice.module.css";

const styles = {
  card: classes["card"] ?? "",
  label: classes["label"] ?? "",
};

type McpAccessChoiceProps = {
  canOfferWrite: boolean;
  isDisabled: boolean;
  onChange: (value: McpAccessLevel) => void;
  value: McpAccessLevel;
};

/** Both access levels as cards, so that the person sees what each one allows. */
export function McpAccessChoice({
  canOfferWrite,
  isDisabled,
  onChange,
  value,
}: McpAccessChoiceProps) {
  const t = useOAuthConsentTranslations();
  const options = [
    {
      description: t("PermissionReadDescription"),
      isUnavailable: false,
      label: t("PermissionReadLabel"),
      value: "read",
    },
    {
      description: t("PermissionFullDescription"),
      isUnavailable: !canOfferWrite,
      label: t("PermissionFullLabel"),
      value: "full",
    },
  ] as const;

  return (
    <Radio.Group
      classNames={{ label: styles.label }}
      label={t("PermissionLabel")}
      onChange={(next) => onChange(next === "full" ? "full" : "read")}
      value={value}
    >
      <Stack gap="xs">
        {options.map((option) => {
          const isOptionDisabled = isDisabled || option.isUnavailable;
          return (
            <Radio.Card
              className={styles.card}
              data-testid={`oauth-consent-access-${option.value}`}
              disabled={isOptionDisabled}
              key={option.value}
              radius="md"
              // A radio group is one tab stop. The arrow keys move between the cards.
              tabIndex={option.value === value ? 0 : -1}
              value={option.value}
            >
              <Group align="flex-start" gap="sm" wrap="nowrap">
                <Radio.Indicator color="branding-primary" disabled={isOptionDisabled} />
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
          );
        })}
      </Stack>
    </Radio.Group>
  );
}
