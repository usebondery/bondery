"use client";

import { ModalFooter, ModalScrollLayout } from "@bondery/mantine-next";
import type { CarddavDevice, CarddavSettings } from "@bondery/schemas";
import { Group, List, ListItem, Stack, Text } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { CardDavDevicesList } from "./CardDavDevicesList";

interface CardDavAboutStepProps {
  carddav: CarddavSettings;
  onAddDevice: () => void;
  onClose: () => void;
  onRotate: (device: CarddavDevice) => void;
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

/**
 * The home of the CardDAV modal: what CardDAV sync does and covers, every connected device with its
 * actions, and the Add device button. Everything about CardDAV devices lives here, as everything
 * about MCP lives in its modal.
 */
export function CardDavAboutStep({
  carddav,
  onAddDevice,
  onClose,
  onRotate,
}: CardDavAboutStepProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");

  return (
    <ModalScrollLayout
      footer={<ModalFooter actionLabel={tApiKeys("DoneButton")} mt={0} onAction={onClose} />}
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

        <CardDavDevicesList
          devices={carddav.devices}
          maxDevices={carddav.maxDevices}
          onAddDevice={onAddDevice}
          onRotate={onRotate}
        />
      </Stack>
    </ModalScrollLayout>
  );
}
