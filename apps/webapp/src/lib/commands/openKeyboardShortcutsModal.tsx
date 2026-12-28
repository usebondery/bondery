"use client";

import { ModalTitle } from "@bondery/mantine-next";
import type { TranslateFn } from "@bondery/translations";
import { Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconKeyboard } from "@tabler/icons-react";
import { useChatPageTranslations, useCommandPaletteTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";
import { CommandShortcutHint } from "./CommandShortcutHint";
import { COMMAND_CATALOG } from "./catalog";
import type { CommandCatalogEntry, CommandPaletteGroup } from "./types";

const SHORTCUT_GROUPS: readonly CommandPaletteGroup[] = ["actions", "help"];

function KeyboardShortcutsModalTitle() {
  const t = useCommandPaletteTranslations();
  return <ModalTitle icon={<IconKeyboard size={24} />} text={t("KeyboardShortcuts")} />;
}

function commandLabel(
  command: CommandCatalogEntry,
  tPalette: TranslateFn<"CommandPalette">,
  tChat: TranslateFn<"ChatPage">,
): string {
  if (command.showInPalette) {
    return tPalette(command.labelKey);
  }
  if (command.id === "dictate") {
    return tChat(command.chatLabelKey);
  }
  return tPalette(command.labelKey);
}

function KeyboardShortcutsList() {
  const t = useCommandPaletteTranslations();
  const tChat = useChatPageTranslations();
  const groupLabel: Record<CommandPaletteGroup, string> = {
    actions: t("ActionsGroup"),
    help: t("HelpGroup"),
  };

  return (
    <Stack gap="md">
      {SHORTCUT_GROUPS.map((group) => {
        const items = COMMAND_CATALOG.filter(
          (command) => command.hotkey && command.paletteGroup === group,
        );
        if (items.length === 0) {
          return null;
        }
        return (
          <Stack gap="xs" key={group}>
            <Text fw={600} size="sm">
              {groupLabel[group]}
            </Text>
            {items.map((command) => (
              <Group justify="space-between" key={command.id} wrap="nowrap">
                <Text size="sm">{commandLabel(command, t, tChat)}</Text>
                <CommandShortcutHint commandId={command.id} />
              </Group>
            ))}
          </Stack>
        );
      })}
    </Stack>
  );
}

export function openKeyboardShortcutsModal(): void {
  const modalId = createModalId("keyboard-shortcuts");
  modals.open({
    children: <KeyboardShortcutsList />,
    modalId,
    size: "md",
    title: <KeyboardShortcutsModalTitle />,
  });
}
