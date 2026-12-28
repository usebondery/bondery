"use client";

import { useHotkeys } from "@mantine/hooks";
import { IconFileImport, IconUser, IconUserPlus } from "@tabler/icons-react";
import { PageHeader } from "@/components/shell/PageHeader";
import { peopleSearchActions } from "@/components/shell/PeopleSearchSpotlight";
import { usePeoplePageTranslations } from "@/lib/i18n/generated/hooks";
import { routeSettings } from "@/lib/navigation/route/settings";
import { HOTKEYS } from "@/lib/platform/config";
import { openAddContactModal } from "../modals/openAddContactModal";

/**
 * Client component for the People page header.
 * Separated from the table so the header renders immediately (zero data
 * dependency) while the contacts table streams in via Suspense.
 */
export function PeopleHeaderClient() {
  const t = usePeoplePageTranslations();

  useHotkeys([
    [HOTKEYS.ADD_PERSON, () => openAddContactModal()],
    [HOTKEYS.FIND_PERSON, () => peopleSearchActions.open()],
  ]);

  return (
    <PageHeader
      helpDoc="concepts.people"
      helpLabel={t("HeaderDescription")}
      icon={IconUser}
      primaryAction={{
        icon: IconUserPlus,
        label: t("AddPerson"),
        onClick: () => openAddContactModal(),
        shortcut: HOTKEYS.ADD_PERSON,
      }}
      secondaryAction={{
        href: routeSettings("data-management"),
        icon: IconFileImport,
        label: t("ImportContacts"),
        scroll: false,
      }}
      title={t("Title")}
    />
  );
}
