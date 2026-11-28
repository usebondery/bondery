"use client";

import { docHref } from "@bondery/helpers";
import { ModalFooter } from "@bondery/mantine-next";
import type { CarddavSettings } from "@bondery/schemas";
import { Anchor, Button, Group, List, ListItem, Stack, Text, Tooltip } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useCardDavSyncLabels } from "../../hooks/useCardDavSyncLabels";

interface CardDavAboutStepProps {
  carddav: CarddavSettings;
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

/** What CardDAV sync does, what it covers, the connected devices and the Add device button. */
export function CardDavAboutStep({ carddav, onAddDevice, onClose }: CardDavAboutStepProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const syncLabel = useCardDavSyncLabels();
  const atLimit = carddav.devices.length >= carddav.maxDevices;

  return (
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

      <Anchor href={docHref("bondery.carddav")} rel="noopener noreferrer" size="sm" target="_blank">
        {t("LearnMoreDocs")}
      </Anchor>

      {carddav.devices.length > 0 ? (
        <Stack gap={4}>
          <Text fw={600} size="sm">
            {t("DevicesLabel")}
          </Text>
          {carddav.devices.map((device) => (
            <Group gap="xs" justify="space-between" key={device.id} wrap="nowrap">
              <Text size="sm" truncate>
                {device.name}
              </Text>
              <Text c="dimmed" size="xs" style={{ flexShrink: 0 }}>
                {syncLabel(device).label}
              </Text>
            </Group>
          ))}
        </Stack>
      ) : null}

      <Tooltip
        disabled={!atLimit}
        label={atLimit ? t("LimitReached", { count: carddav.maxDevices }) : undefined}
      >
        <span>
          <Button
            disabled={atLimit}
            leftSection={<IconPlus size={16} />}
            onClick={onAddDevice}
            variant="outline"
          >
            {t("AddDeviceButton")}
          </Button>
        </span>
      </Tooltip>

      <ModalFooter actionLabel={tApiKeys("DoneButton")} onAction={onClose} />
    </Stack>
  );
}
