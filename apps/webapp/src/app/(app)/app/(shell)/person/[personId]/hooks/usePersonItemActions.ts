"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import { notifications } from "@mantine/notifications";
import {
  IconArrowMerge,
  IconBrandLinkedin,
  IconCalendarPlus,
  IconId,
  IconShare,
  IconTrash,
  IconUsersPlus,
} from "@tabler/icons-react";
import { useBatchEnrichFromLinkedIn } from "@/components/extension/useBatchEnrichFromLinkedIn";
import type { PageItemAction } from "@/components/shell/PageItemActions";
import { downloadContactVcard } from "@/lib/api/domains/contacts";
import { useRunCommand } from "@/lib/commands";
import {
  useAddPeopleToGroupSelectionModalTranslations,
  useCommonTranslations,
  useContactActionMenuTranslations,
  useEnrichFromLinkedInTranslations,
  useInteractionsPageTranslations,
  useMergeWithModalTranslations,
  useShareContactModalTranslations,
} from "@/lib/i18n/generated/hooks";

interface UsePersonItemActionsOptions {
  contact: Contact | null;
  /** The Myself page: no log interaction, groups, merge or delete. */
  myselfMode: boolean;
  onDelete: () => void;
  onEditGroups: () => void;
  onMergeWith: () => void;
  onShare: () => void;
}

/** Actions on the person of the page, for `PageHeader`. Empty until the contact has loaded. */
export function usePersonItemActions({
  contact,
  myselfMode,
  onDelete,
  onEditGroups,
  onMergeWith,
  onShare,
}: UsePersonItemActionsOptions): PageItemAction[] {
  const tMerge = useMergeWithModalTranslations();
  const tShare = useShareContactModalTranslations();
  const tEnrich = useEnrichFromLinkedInTranslations();
  const tActions = useContactActionMenuTranslations();
  const tInteractions = useInteractionsPageTranslations();
  const tEditGroups = useAddPeopleToGroupSelectionModalTranslations();
  const tCommon = useCommonTranslations();
  const { startForPerson } = useBatchEnrichFromLinkedIn();
  const run = useRunCommand();

  if (!contact) {
    return [];
  }

  const handleExport = async () => {
    try {
      const response = await downloadContactVcard(contact.id);

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const firstName = contact.firstName || "contact";
      const lastName = contact.lastName ?? "";
      a.download = lastName ? `${firstName}_${lastName}.vcf` : `${firstName}.vcf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      notifications.show(
        successNotificationTemplate({
          description: tActions("ExportSuccessDescription"),
          title: tActions("ExportSuccess"),
        }),
      );
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: tActions("ExportError"),
        }),
      );
    }
  };

  const share: PageItemAction = {
    icon: IconShare,
    key: "share",
    label: tShare("ActionLabelMenu"),
    onClick: onShare,
    phonePlacement: "bar",
  };
  const downloadVcard: PageItemAction = {
    icon: IconId,
    key: "downloadVcard",
    label: tActions("DownloadVCard"),
    onClick: () => detachPromise(handleExport()),
    phonePlacement: myselfMode ? "bar" : "menu",
  };
  const enrich: PageItemAction = {
    icon: IconBrandLinkedin,
    key: "enrich",
    label: tEnrich("MenuLabel"),
    onClick: () => startForPerson(contact.id, contact.linkedin),
    phonePlacement: myselfMode ? "bar" : "menu",
  };

  if (myselfMode) {
    return [share, downloadVcard, enrich];
  }

  return [
    {
      desktopMenu: false,
      icon: IconCalendarPlus,
      key: "logInteraction",
      label: tInteractions("AddActivity"),
      onClick: () => run("log-interaction"),
      phonePlacement: "bar",
    },
    {
      desktopMenu: false,
      icon: IconUsersPlus,
      key: "editGroups",
      label: tEditGroups("Title"),
      onClick: onEditGroups,
      phonePlacement: "bar",
    },
    share,
    downloadVcard,
    enrich,
    {
      disabled: Boolean(contact.myself),
      disabledTooltip: tActions("CannotMergeMyself"),
      icon: IconArrowMerge,
      key: "merge",
      label: tMerge("ActionLabelMenu"),
      onClick: onMergeWith,
    },
    {
      color: "red",
      disabled: Boolean(contact.myself),
      disabledTooltip: tActions("CannotDeleteMyself"),
      icon: IconTrash,
      key: "delete",
      label: tActions("DeleteContact"),
      onClick: onDelete,
    },
  ];
}
