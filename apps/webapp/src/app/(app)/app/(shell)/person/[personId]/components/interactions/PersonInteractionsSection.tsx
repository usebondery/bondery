"use client";

import { detachPromise } from "@bondery/helpers/async";
import { NEXT_ACTION_PARAM, NEXT_ACTIONS } from "@bondery/helpers/globals/webapp-query";
import {
  errorNotificationTemplate,
  loadingNotificationTemplate,
  ModalTitle,
  successNotificationTemplate,
} from "@bondery/mantine-next";
import type { Activity, Contact, PersonPreview } from "@bondery/schemas";
import { Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCopy, IconTrash } from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { InteractionsList } from "@/components/interactions/InteractionsList";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { ShellScrollLoadMore } from "@/components/shell/ShellScrollLoadMore";
import { useCommonTranslations, useInteractionsPageTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import {
  useContactInteractionsInfiniteQuery,
  useContactsSelectableListQuery,
} from "@/lib/query/hooks/useContacts";
import {
  useCreateInteractionMutation,
  useDeleteInteractionMutation,
} from "@/lib/query/hooks/useInteractions";
import { PERSON_SELECTABLE_CONTACTS } from "@/lib/query/personPageQueryParams";
import { openNewActivityModal } from "../../../../interactions/components/openNewActivityModal";

interface PersonInteractionsSectionProps {
  contact: Contact;
  personId: string;
}

export function PersonInteractionsSection({ personId, contact }: PersonInteractionsSectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const t = useInteractionsPageTranslations();
  const tCommon = useCommonTranslations();
  const deleteInteractionMutation = useDeleteInteractionMutation(personId);
  const createInteractionMutation = useCreateInteractionMutation(personId);
  const addInteractionTriggeredRef = useRef<boolean>(false);
  const {
    data: interactionsData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useContactInteractionsInfiniteQuery(personId);
  const activities = interactionsData?.pages.flatMap((page) => page.activities) ?? [];
  const hasMore = hasNextPage ?? false;
  const { data: selectableContactsData } = useContactsSelectableListQuery(
    PERSON_SELECTABLE_CONTACTS,
  );

  const selectableContacts = (selectableContactsData?.contacts ?? []).filter(
    (candidate) => candidate.id !== personId,
  );

  const contactsById = (() => new Map([[contact.id, contact]]))();

  const sortedActivities = [...activities].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  const activityModalContacts = (() => {
    const merged = [contact, ...selectableContacts];
    const byId = new Map(merged.map((candidate) => [candidate.id, candidate]));
    return Array.from(byId.values());
  })();

  const contactsHasMore = selectableContactsData?.pagination.hasMore ?? false;

  useEffect(() => {
    if (addInteractionTriggeredRef.current) {
      return;
    }

    if (searchParams.get(NEXT_ACTION_PARAM) !== NEXT_ACTIONS.ADD_INTERACTION) {
      return;
    }

    addInteractionTriggeredRef.current = true;

    openNewActivityModal({
      contacts: activityModalContacts,
      contactsHasMore,
      initialParticipantIds: [contact.id],
    });

    const params = new URLSearchParams(searchParams.toString());
    params.delete(NEXT_ACTION_PARAM);
    const nextUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
    router.replace(routeAssert(nextUrl));
  }, [searchParams, activityModalContacts, contact.id, contactsHasMore, pathname, router]);

  const handleActivityClick = (activity: Activity) => {
    openNewActivityModal({
      activity,
      contacts: activityModalContacts,
      contactsHasMore,
    });
  };

  const resolveParticipants = (activity: Activity): PersonPreview[] =>
    (activity.participants ?? []).flatMap((participant) => {
      const participantId = typeof participant === "string" ? participant : participant.id;
      const knownContact = contactsById.get(participantId);
      if (knownContact) {
        return [knownContact];
      }
      if (!participantId || typeof participant === "string") {
        return [];
      }
      return [
        {
          avatar: participant.avatar || null,
          firstName: participant.firstName || t("UnknownPerson"),
          headline: participant.headline,
          id: participantId,
          lastName: participant.lastName || null,
          location: participant.location,
          middleName: participant.middleName,
        },
      ];
    });

  const handleDelete = (activity: Activity) => {
    openStandardConfirmModal({
      cancelLabel: t("Cancel"),
      confirmColor: "red",
      confirmLabel: t("DeleteAction"),
      message: <Text size="sm">{t("DeleteConfirmMessage")}</Text>,
      onConfirm: async () => {
        try {
          await deleteInteractionMutation.mutateAsync(activity.id);
        } catch {
          notifications.show(
            errorNotificationTemplate({
              description: t("DeleteFailed"),
              title: t("CouldNotDelete"),
            }),
          );
        }
      },
      title: (
        <ModalTitle
          icon={<IconTrash size={20} />}
          isDangerous={true}
          text={t("DeleteConfirmTitle")}
        />
      ),
    });
  };

  const handleDuplicate = async (activity: Activity) => {
    const participantIds = (activity.participants ?? [])
      .map((participant) => (typeof participant === "string" ? participant : participant.id))
      .filter((id): id is string => Boolean(id));

    const loadingNotificationId = notifications.show({
      ...loadingNotificationTemplate({
        description: t("DuplicateInteraction.LoadingDescription"),
        title: tCommon("feedback.duplicating"),
      }),
    });

    try {
      const created = await createInteractionMutation.mutateAsync({
        date: activity.date,
        description: activity.description ?? "",
        participantIds,
        title: activity.title ?? "",
        type: activity.type,
      });

      notifications.update({
        ...successNotificationTemplate({
          action: {
            label: tCommon("actions.viewInteraction"),
            onClick: () => {
              openNewActivityModal({
                activity: created,
                contacts: activityModalContacts,
                contactsHasMore,
              });
            },
          },
          icon: <IconCopy size={18} />,
          reason: "elsewhere",
          title: t("ActivityDuplicated"),
        }),
        id: loadingNotificationId,
      });
    } catch {
      notifications.update({
        ...errorNotificationTemplate({
          description: t("DuplicateFailed"),
          title: t("CouldNotDuplicate"),
        }),
        id: loadingNotificationId,
      });
    }
  };

  return (
    <Stack gap="xl">
      <InteractionsList
        actionsLabel={t("TableColumnActions")}
        activities={sortedActivities}
        deleteLabel={t("DeleteAction")}
        duplicateLabel={t("DuplicateAction")}
        editLabel={t("EditAction")}
        onDelete={handleDelete}
        onDuplicate={handleDuplicate}
        onEdit={(activity) => {
          openNewActivityModal({
            activity,
            contacts: activityModalContacts,
            contactsHasMore,
          });
        }}
        onOpen={handleActivityClick}
        resolveParticipants={resolveParticipants}
      />

      <ShellScrollLoadMore
        errorLabel={t("LoadMoreError")}
        fallbackLabel={t("LoadMoreBatch")}
        hasMore={hasMore}
        isFetchingNextPage={isFetchingNextPage}
        isFetchNextPageError={isFetchNextPageError}
        onLoadMore={() => {
          detachPromise(fetchNextPage());
        }}
        retryLabel={t("LoadMoreRetry")}
      />

      {activities.length === 0 && (
        <Text c="dimmed" py="xl" size="sm" ta="center">
          {t("NoActivitiesWithPerson")}
        </Text>
      )}
    </Stack>
  );
}
