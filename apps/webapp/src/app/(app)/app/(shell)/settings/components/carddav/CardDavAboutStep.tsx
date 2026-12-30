"use client";

import { ModalFooter, ModalScrollLayout } from "@bondery/mantine-next";
import { Group, List, ListItem, Stack, Text } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

interface CardDavAboutStepProps {
  onAddDevice: () => void;
  onClose: () => void;
}

function ItemList({ items, title }: { items: string[]; title: string }) {
  return (
    <Stack gap={4} style={{ flex: "1 1 12rem" }}>
      <Text fw={600} size="sm">
        {title}
      </Text>
      <List c="dimmed" size="sm" spacing={2}>
        {items.map((item) => (
          <ListItem key={item}>{item}</ListItem>
        ))}
      </List>
    </Stack>
  );
}

/** First step of the CardDAV setup: what syncs and what does not. */
export function CardDavAboutStep({ onAddDevice, onClose }: CardDavAboutStepProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");

  return (
    <ModalScrollLayout
      footer={
        <ModalFooter
          actionLabel={t("AddDeviceButton")}
          cancelLabel={tApiKeys("Cancel")}
          mt={0}
          onAction={onAddDevice}
          onCancel={onClose}
        />
      }
    >
      <Stack gap="md">
        <Text size="sm">{t("AboutDescription")}</Text>

        <Group align="flex-start" gap="lg">
          <ItemList
            items={[t("SyncsItem1"), t("SyncsItem2"), t("SyncsItem3")]}
            title={t("SyncsTitle")}
          />
          <ItemList
            items={[t("StaysItem1"), t("StaysItem2"), t("StaysItem3")]}
            title={t("StaysTitle")}
          />
        </Group>
      </Stack>
    </ModalScrollLayout>
  );
}
