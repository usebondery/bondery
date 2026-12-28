"use client";

import { ButtonLink } from "@bondery/mantine-next";
import { Button, Group, Text, Tooltip } from "@mantine/core";
import { IconAddressBook, IconUser, IconUserPlus } from "@tabler/icons-react";
import { PageHeader } from "@/components/shell/PageHeader";
import { CommandShortcutHint, useRunCommand } from "@/lib/commands";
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
      primaryAction={
        <Tooltip
          label={
            <Group gap="xs" wrap="nowrap">
              <Text inherit size="xs">
                {t("AddPerson")}
              </Text>
              <CommandShortcutHint commandId="add-person" />
            </Group>
          }
        >
          <Button
            leftSection={<IconUserPlus size={16} />}
            onClick={() => run("add-person")}
            size="md"
          >
            {t("AddPerson")}
          </Button>
        </Tooltip>
      }
      secondaryAction={
        <ButtonLink
          href={routeSettings("data-management")}
          leftSection={<IconAddressBook size={16} />}
          scroll={false}
          size="md"
          variant="outline"
        >
          {t("ImportContacts")}
        </ButtonLink>
      }
      title={t("Title")}
    />
  );
}
