"use client";

import { WEBAPP_ROUTES, WEBSITE_ROUTES } from "@bondery/helpers/globals/paths";
import { Kbd, parseShortcutKeys } from "@bondery/mantine-next";
import { Spotlight } from "@mantine/spotlight";
import {
  IconBook2,
  IconCalendarPlus,
  IconDatabaseImport,
  IconFileZip,
  IconMail,
  IconSearch,
  IconUserCircle,
  IconUserPlus,
  IconUserSearch,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import { openAddContactModal } from "@/app/(app)/app/(shell)/people/components/modals/openAddContactModal";
import { openBonderyExportModal } from "@/app/(app)/app/(shell)/settings/components/modals/openBonderyExportModal";
import { openBonderyImportModal } from "@/app/(app)/app/(shell)/settings/components/modals/openBonderyImportModal";
import {
  useAppNavigationTranslations,
  useCommandPaletteTranslations,
} from "@/lib/i18n/generated/hooks";
import { optimisticPersonDocumentTitle } from "@/lib/metadata/optimisticTitles";
import { useNavigateWithTitle } from "@/lib/metadata/useNavigateWithTitle";
import { routeAssert } from "@/lib/navigation/route/assert";
import { routePerson } from "@/lib/navigation/route/person";
import { HOTKEYS } from "@/lib/platform/config";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { useAppNavigationLinks } from "./navigationSidebar";
import { peopleSearchActions } from "./PeopleSearchSpotlight";

export function CommandPalette() {
  const t = useCommandPaletteTranslations();
  const tNav = useAppNavigationTranslations();
  const router = useRouter();
  const { navigateWithTitle } = useNavigateWithTitle();
  const { chatLink, primaryLinks, secondaryLinks } = useAppNavigationLinks();
  const { websiteUrl } = useWebappRuntimeConfig();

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

  return (
    <Spotlight
      actions={[
        {
          actions: [
            {
              description: t("LogInteractionDescription"),
              id: "log-interaction",
              keywords: ["interaction", "log", "meeting", "call", "activity", "new"],
              label: t("LogInteraction"),
              leftSection: <IconCalendarPlus size={20} stroke={1.5} />,
              onClick: () =>
                openNewActivityModal({
                  contacts: [],
                  onCreated: () => router.push(routeAssert(WEBAPP_ROUTES.INTERACTIONS)),
                }),
              rightSection: <Kbd keys={parseShortcutKeys(HOTKEYS.LOG_INTERACTION)} size="xs" />,
            },
            {
              description: t("AddPersonDescription"),
              id: "add-person",
              keywords: ["person", "contact", "add", "create", "new"],
              label: t("AddPerson"),
              leftSection: <IconUserPlus size={20} stroke={1.5} />,
              onClick: () =>
                openAddContactModal({
                  onCreated: (contact) =>
                    navigateWithTitle(
                      routePerson(contact.id),
                      optimisticPersonDocumentTitle(contact),
                    ),
                }),
              rightSection: <Kbd keys={parseShortcutKeys(HOTKEYS.ADD_PERSON)} size="xs" />,
            },
            {
              description: t("FindPersonDescription"),
              id: "find-person",
              keywords: ["find", "search", "person", "contact", "lookup"],
              label: t("FindPerson"),
              leftSection: <IconUserSearch size={20} stroke={1.5} />,
              onClick: () => peopleSearchActions.open(),
              rightSection: <Kbd keys={parseShortcutKeys(HOTKEYS.FIND_PERSON)} size="xs" />,
            },
            {
              description: t("ExportDataDescription"),
              id: "export-data",
              keywords: ["export", "download", "zip", "data"],
              label: t("ExportData"),
              leftSection: <IconFileZip size={20} stroke={1.5} />,
              onClick: () => openBonderyExportModal({ entryPoint: "command_palette" }),
            },
            {
              description: t("ImportDataDescription"),
              id: "import-data",
              keywords: ["import", "zip", "data"],
              label: t("ImportData"),
              leftSection: <IconDatabaseImport size={20} stroke={1.5} />,
              onClick: () => openBonderyImportModal({ entryPoint: "command_palette" }),
            },
          ],
          group: t("ActionsGroup"),
        },
        {
          actions: navActions,
          group: t("NavigateGroup"),
        },
        {
          actions: [
            {
              description: t("DocumentationDescription"),
              id: "docs",
              keywords: ["docs", "help", "documentation", "guide", "learn"],
              label: t("Documentation"),
              leftSection: <IconBook2 size={20} stroke={1.5} />,
              onClick: () => window.open(`${websiteUrl}${WEBSITE_ROUTES.DOCS}`, "_blank"),
            },
            {
              description: t("ContactUsDescription"),
              id: "contact",
              keywords: ["contact", "support", "help", "feedback", "email"],
              label: t("ContactUs"),
              leftSection: <IconMail size={20} stroke={1.5} />,
              onClick: () => window.open(`${websiteUrl}${WEBSITE_ROUTES.CONTACT}`, "_blank"),
            },
          ],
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
    />
  );
}

export { spotlight } from "@mantine/spotlight";
