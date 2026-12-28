"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { Spotlight } from "@mantine/spotlight";
import { IconSearch, IconUserCircle } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import {
  CommandShortcutHint,
  commandHotkey,
  usePaletteCommands,
  useRunCommand,
} from "@/lib/commands";
import {
  useAppNavigationTranslations,
  useCommandPaletteTranslations,
} from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { useAppNavigationLinks } from "./navigationSidebar";

export function CommandPalette() {
  const t = useCommandPaletteTranslations();
  const tNav = useAppNavigationTranslations();
  const router = useRouter();
  const { chatLink, primaryLinks, secondaryLinks } = useAppNavigationLinks();
  const run = useRunCommand();
  const paletteCommands = usePaletteCommands();

  // `useAppNavigationLinks` has already dropped the destinations this deployment cannot offer,
  // so a hidden feature has no palette entry either. See ADR 0038 section 7.
  const navActions = [
    ...primaryLinks,
    ...(chatLink ? [chatLink] : []),
    ...secondaryLinks,
    {
      href: routeAssert(WEBAPP_ROUTES.MYSELF),
      icon: IconUserCircle,
      label: tNav("Myself"),
    },
  ].map((link) => ({
    description: t("GoToDescription", { label: link.label }),
    id: `goto-${link.href}`,
    keywords: ["go", "navigate", "open", link.label.toLowerCase()],
    label: link.label,
    leftSection: <link.icon size={20} stroke={1.5} />,
    onClick: () => router.push(link.href),
  }));

  const toPaletteAction = (command: (typeof paletteCommands)[number]) => ({
    description: t(command.descriptionKey),
    id: command.id,
    keywords: [...command.keywords],
    label: t(command.labelKey),
    leftSection: <command.icon size={20} stroke={1.5} />,
    onClick: () => run(command.id),
    rightSection: command.hotkey ? <CommandShortcutHint commandId={command.id} /> : undefined,
  });

  const actionCommands = paletteCommands.filter((command) => command.paletteGroup === "actions");
  const helpCommands = paletteCommands.filter((command) => command.paletteGroup === "help");

  return (
    <Spotlight
      actions={[
        {
          actions: actionCommands.map(toPaletteAction),
          group: t("ActionsGroup"),
        },
        {
          actions: navActions,
          group: t("NavigateGroup"),
        },
        {
          actions: helpCommands.map(toPaletteAction),
          group: t("HelpGroup"),
        },
      ]}
      clearQueryOnClose
      highlightQuery
      limit={12}
      nothingFound={t("NothingFound")}
      scrollAreaProps={{ h: 320 }}
      searchProps={{
        leftSection: <IconSearch size={18} stroke={1.5} />,
        placeholder: t("SearchPlaceholder"),
      }}
      shortcut={commandHotkey("command-palette")}
    />
  );
}

export { spotlight } from "@mantine/spotlight";
