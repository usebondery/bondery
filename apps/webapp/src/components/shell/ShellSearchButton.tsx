"use client";

import { ActionIconButton } from "@bondery/mantine-next";
import { IconSearch } from "@tabler/icons-react";
import { useAppNavigationTranslations } from "@/lib/i18n/generated/hooks";
import { spotlight } from "./CommandPalette";
import { openPhoneKeyboard } from "./openPhoneKeyboard";
import classes from "./ShellSearchButton.module.css";

const styles = {
  root: classes["root"] ?? "",
};

/** The icon renders at 24px: 24 / 48. */
const BUTTON_SIZE = 48;
const ICON_SIZE = 24;

/** Phone-only round button at the bottom start of the screen. It opens the command palette. */
export function ShellSearchButton() {
  const t = useAppNavigationTranslations();

  return (
    <div className={styles.root}>
      <ActionIconButton
        aria-label={t("Search")}
        icon={<IconSearch />}
        iconScale={ICON_SIZE / BUTTON_SIZE}
        onClick={() => {
          openPhoneKeyboard();
          spotlight.open();
        }}
        radius="xl"
        size={BUTTON_SIZE}
        variant="default"
      />
    </div>
  );
}
