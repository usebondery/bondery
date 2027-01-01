"use client";

import { detachPromise } from "@bondery/helpers/async";
import type { Contact } from "@bondery/schemas";
import {
  IconArrowMerge,
  IconBrandLinkedin,
  IconCalendarPlus,
  IconShare,
  IconTrash,
  IconUsersPlus,
} from "@tabler/icons-react";
import { useVcardActions } from "@/components/contacts/hooks/useVcardActions";
import { useBatchEnrichFromLinkedIn } from "@/components/extension/useBatchEnrichFromLinkedIn";
import type { PageItemAction } from "@/components/shell/PageItemActions";
import { useRunCommand } from "@/lib/commands";
import {
  useAddPeopleToGroupSelectionModalTranslations,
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
  const { startForPerson } = useBatchEnrichFromLinkedIn();
  const run = useRunCommand();
  const vcardActions = useVcardActions();

  if (!contact) {
    return [];
  }

  const share: PageItemAction = {
    icon: IconShare,
    key: "share",
    label: tShare("ActionLabelMenu"),
    onClick: onShare,
    phonePlacement: "bar",
  };
  const vcard = vcardActions.map(
    ({ icon, key, label, run: runVcard }): PageItemAction => ({
      icon,
      key,
      label,
      onClick: () => detachPromise(runVcard([contact])),
      phonePlacement: myselfMode && key === "downloadVcard" ? "bar" : "menu",
    }),
  );
  const enrich: PageItemAction = {
    icon: IconBrandLinkedin,
    key: "enrich",
    label: tEnrich("MenuLabel"),
    onClick: () => startForPerson(contact.id, contact.linkedin),
    phonePlacement: myselfMode ? "bar" : "menu",
  };

  if (myselfMode) {
    return [share, ...vcard, enrich];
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
    ...vcard,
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
