"use client";

import { IconFileImport, IconUser, IconUserPlus } from "@tabler/icons-react";
import { PageHeader } from "@/components/shell/PageHeader";
import { useRunCommand } from "@/lib/commands";
import { usePeoplePageTranslations } from "@/lib/i18n/generated/hooks";
import { routeSettings } from "@/lib/navigation/route/settings";

/**
 * Client component for the People page header.
 * Separated from the table so the header renders immediately (zero data
 * dependency) while the contacts table streams in via Suspense.
 */
export function PeopleHeaderClient() {
  const t = usePeoplePageTranslations();
  const run = useRunCommand();

  return (
    <PageHeader
      helpDoc="concepts.people"
      helpLabel={t("HeaderDescription")}
      icon={IconUser}
      primaryAction={{
        commandId: "add-person",
        icon: IconUserPlus,
        label: t("AddPerson"),
        onClick: () => run("add-person"),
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
