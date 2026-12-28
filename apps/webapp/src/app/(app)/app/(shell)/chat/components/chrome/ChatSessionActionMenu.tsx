"use client";

import { DotsMenuButton } from "@bondery/mantine-next";
import { Menu, MenuItem } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { useChatPageTranslations } from "@/lib/i18n/generated/hooks";

interface ChatSessionActionMenuProps {
  onDelete: () => void;
}

export function ChatSessionActionMenu({ onDelete }: ChatSessionActionMenuProps) {
  const t = useChatPageTranslations();
  const [opened, setOpened] = useState(false);

  return (
    <Menu
      onClose={() => setOpened(false)}
      onOpen={() => setOpened(true)}
      opened={opened}
      position="bottom-end"
      shadow="md"
    >
      <Menu.Target>
        <DotsMenuButton aria-label={t("actionsButton")} opened={opened} size="xl" />
      </Menu.Target>
      <Menu.Dropdown>
        <MenuItem color="red" leftSection={<IconTrash size={16} />} onClick={onDelete}>
          {t("deleteSession")}
        </MenuItem>
      </Menu.Dropdown>
    </Menu>
  );
}
