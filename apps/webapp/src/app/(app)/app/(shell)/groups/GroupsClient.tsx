"use client";

import {
  errorNotificationTemplate,
  loadingNotificationTemplate,
  ModalTitle,
  successNotificationTemplate,
} from "@bondery/mantine-next";
import type { GroupWithCount } from "@bondery/schemas";
import { Group, SimpleGrid, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPlus, IconTrash, IconUsersGroup, IconUsersPlus } from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { EmptyState } from "@/components/shell/message/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { captureEvent } from "@/lib/analytics/client";
import {
  useCommonTranslations,
  useEmptyPageTranslations,
  useGroupsPageTranslations,
} from "@/lib/i18n/generated/hooks";
import { optimisticGroupDocumentTitle } from "@/lib/metadata/optimisticTitles";
import { useNavigateWithTitle } from "@/lib/metadata/useNavigateWithTitle";
import { routeGroup } from "@/lib/navigation/route/group";
import { routeWithQuery } from "@/lib/navigation/route/query";
import {
  useDeleteGroupMutation,
  useDuplicateGroupMutation,
  useGroupsListQuery,
} from "@/lib/query/hooks/useGroups";
import { isPageLoadFailure } from "@/lib/query/pageLoadFailure";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { GroupCard } from "./components/GroupCard";
import { GROUPS_GRID_PROPS } from "./components/groupsGrid";
import { openAddGroupModal } from "./components/openAddGroupModal";
import { openAddPeopleToGroupModal } from "./components/openAddPeopleToGroupModal";
import { openEditGroupModal } from "./components/openEditGroupModal";
import { SortMenu, type SortOption } from "./components/SortMenu";

const LIST_PARAMS = { previewLimit: 3 };

export function GroupsClient() {
  const t = useGroupsPageTranslations();
  const tEmpty = useEmptyPageTranslations();
  const tCommon = useCommonTranslations();
  const router = useRouter();
  const { navigateWithTitle } = useNavigateWithTitle();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data, error, isError } = useGroupsListQuery(LIST_PARAMS);
  const deleteGroupMutation = useDeleteGroupMutation();
  const duplicateGroupMutation = useDuplicateGroupMutation();
  const initialGroups = data?.groups ?? [];
  const totalCount = data?.totalCount ?? 0;

  const sortParam = searchParams.get("sort");
  const sortBy: SortOption =
    sortParam === "count-asc" ||
    sortParam === "count-desc" ||
    sortParam === "alpha-asc" ||
    sortParam === "alpha-desc"
      ? sortParam
      : "count-desc";

  const handleSortChange = (option: SortOption) => {
    const params = new URLSearchParams(searchParams);
    params.set("sort", option);
    router.replace(routeWithQuery(pathname, params));
  };

  const sortedGroups = (() => {
    const groups = [...initialGroups];
    switch (sortBy) {
      case "alpha-asc":
        return groups.sort((a, b) => a.label.localeCompare(b.label));
      case "alpha-desc":
        return groups.sort((a, b) => b.label.localeCompare(a.label));
      case "count-asc":
        return groups.sort((a, b) => a.contactCount - b.contactCount);
      default:
        return groups.sort((a, b) => b.contactCount - a.contactCount);
    }
  })();

  if (isError && !data && isPageLoadFailure(error)) {
    throw error;
  }

  const handleCardClick = (groupId: string) => {
    const group = initialGroups.find((item) => item.id === groupId);
    if (!group) {
      return;
    }
    navigateWithTitle(routeGroup(group.id), optimisticGroupDocumentTitle(group.label));
  };

  const handleEditGroup = (group: GroupWithCount) => {
    openEditGroupModal({
      groupId: group.id,
      initialColor: group.color ?? "",
      initialDescription: group.description ?? "",
      initialEmoji: group.emoji ?? "",
      initialLabel: group.label,
    });
  };

  const handleAddPeopleToGroup = (group: GroupWithCount) => {
    openAddPeopleToGroupModal({
      groupId: group.id,
      groupLabel: group.label,
    });
  };

  const handleDeleteGroup = (groupId: string) => {
    const group = initialGroups.find((g) => g.id === groupId);
    if (!group) {
      return;
    }

    openStandardConfirmModal({
      cancelLabel: tCommon("actions.cancel"),
      confirmColor: "red",
      confirmLabel: tCommon("actions.delete"),
      message: <Text size="sm">{t("DeleteGroup.Message", { label: group.label })}</Text>,
      onConfirm: async () => {
        const loadingNotification = notifications.show({
          ...loadingNotificationTemplate({
            description: t("DeleteGroup.LoadingDescription", { label: group.label }),
            title: tCommon("feedback.deleting"),
          }),
        });

        try {
          await deleteGroupMutation.mutateAsync(groupId);

          captureEvent("groups:group_delete");
          notifications.hide(loadingNotification);
        } catch {
          notifications.update(
            errorNotificationTemplate({
              description: t("DeleteGroup.ErrorDescription"),
              id: loadingNotification,
              title: t("DeleteGroup.CouldNotDelete", { name: group.label }),
            }),
          );
        }
      },
      title: (
        <ModalTitle
          icon={<IconTrash size={20} />}
          isDangerous={true}
          text={t("DeleteGroup.Title")}
        />
      ),
    });
  };

  const handleDuplicateGroup = async (group: GroupWithCount) => {
    const loadingNotification = notifications.show({
      ...loadingNotificationTemplate({
        description: t("DuplicateGroup.LoadingDescription", { label: group.label }),
        title: tCommon("feedback.duplicating"),
      }),
    });

    try {
      const created = await duplicateGroupMutation.mutateAsync({
        input: {
          color: nonEmpty(group.color) ?? "#1971C2",
          description: group.description ?? "",
          emoji: group.emoji ?? "",
          label: t("DuplicateGroup.DuplicatedName", { name: group.label }),
        },
        sourceGroupId: group.id,
      });
      const createdLabel = t("DuplicateGroup.DuplicatedName", { name: group.label });

      notifications.update(
        successNotificationTemplate({
          action: {
            label: tCommon("actions.viewGroup"),
            onClick: () => {
              navigateWithTitle(routeGroup(created.id), optimisticGroupDocumentTitle(createdLabel));
            },
          },
          id: loadingNotification,
          reason: "elsewhere",
          title: t("DuplicateGroup.CreatedTitle", { name: createdLabel }),
        }),
      );
    } catch {
      notifications.update(
        errorNotificationTemplate({
          description: t("DuplicateGroup.ErrorDescription"),
          id: loadingNotification,
          title: t("DuplicateGroup.CouldNotDuplicate", { name: group.label }),
        }),
      );
    }
  };

  if (!data) {
    return null;
  }

  return (
    <PageWrapper>
      <Stack gap="xl">
        <PageHeader
          helpDoc="concepts.groups"
          helpLabel={t("HeaderDescription")}
          icon={IconUsersGroup}
          primaryAction={{
            icon: IconUsersPlus,
            label: t("CreateNewGroup"),
            onClick: () => openAddGroupModal(),
          }}
          title={t("Title")}
        />

        {sortedGroups.length === 0 ? (
          <EmptyState
            action={{
              icon: IconUsersPlus,
              label: t("CreateNewGroup"),
              onClick: () => openAddGroupModal(),
            }}
            art="groups"
            text={tEmpty("GroupsText")}
            title={tEmpty("GroupsTitle")}
          />
        ) : (
          <Stack>
            <Group justify="space-between">
              <Group gap="md">
                <Text c="dimmed" size="sm">
                  {totalCount} {totalCount === 1 ? "group" : "groups"}
                </Text>
              </Group>
              <SortMenu setSortBy={handleSortChange} sortBy={sortBy} />
            </Group>

            <SimpleGrid {...GROUPS_GRID_PROPS}>
              {sortedGroups.map((group) => (
                <GroupCard
                  fullWidth
                  group={group}
                  key={group.id}
                  onAddPeople={handleAddPeopleToGroup}
                  onClick={handleCardClick}
                  onDelete={handleDeleteGroup}
                  onDuplicate={handleDuplicateGroup}
                  onEdit={handleEditGroup}
                />
              ))}
              <GroupCard
                actionIcon={<IconPlus size={20} />}
                actionLabel={t("CreateNewGroup")}
                compact={false}
                fullWidth
                onActionClick={() => openAddGroupModal()}
                variant="action"
              />
            </SimpleGrid>
          </Stack>
        )}
      </Stack>
    </PageWrapper>
  );
}
