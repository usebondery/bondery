// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { Paper, Stack } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import {
  IconBrandLinkedin,
  IconCopy,
  IconEdit,
  IconTrash,
  IconUserPlus,
  IconUsersGroup,
  IconUsersMinus,
} from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useState, useTransition } from "react";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import ContactsTable, {
  type BulkSelectionAction,
  type ColumnConfig,
  type MenuAction,
  type SortOrder,
} from "@/components/contacts/ContactsTableV2";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { ShellScrollLoadMore } from "@/components/shell/ShellScrollLoadMore";
import { usePatchDocumentTitle } from "@/lib/documentTitle";
import {
  useCommonTranslations,
  useContactsTableTranslations,
  useGroupDetailPageTranslations,
  useGroupsPageTranslations,
  usePeoplePageTranslations,
} from "@/lib/i18n/generated/hooks";
import { useContactsTableCopy } from "@/lib/i18n/useContactsTableCopy";
import { routeAssert } from "@/lib/navigation/route/assert";
import { routeWithQuery } from "@/lib/navigation/route/query";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { parseContactsListParams } from "@/lib/query/contactsListParams";
import { GROUP_CARD_PREVIEW } from "@/lib/query/groupDetailQueryParams";
import {
  useGroupDetailQuery,
  useGroupMembersInfiniteQuery,
  useGroupMembersQuery,
} from "@/lib/query/hooks/useGroups";
import { GroupCard } from "../../groups/components/GroupCard";
import { openAddPeopleToGroupModal } from "../../groups/components/openAddPeopleToGroupModal";
import { useGroupDetailActions } from "./hooks/useGroupDetailActions";
import { useGroupDetailSelection } from "./hooks/useGroupDetailSelection";

interface GroupClientProps {
  groupId: string;
}

export function GroupClient({ groupId }: GroupClientProps) {
  const tGroupDetail = useGroupDetailPageTranslations();
  const tGroups = useGroupsPageTranslations();
  const tContactsTable = useContactsTableTranslations();
  const tPeople = usePeoplePageTranslations();
  const tCommon = useCommonTranslations();
  const { columnDefinitions } = useContactsTableCopy();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const listFilter = parseContactsListParams({
    search: searchParams.get("search") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
  });
  const searchDefaultValue = listFilter.search ?? "";

  const { data: group } = useGroupDetailQuery(groupId);
  const groupLabel = group?.label ?? "";
  usePatchDocumentTitle(groupLabel || undefined);
  const groupEmoji = group?.emoji ?? "";
  const groupColor = group?.color ?? "";

  const {
    data: membersData,
    fetchNextPage,
    hasNextPage,
    isFetchNextPageError,
    isFetchingNextPage,
  } = useGroupMembersInfiniteQuery(groupId, listFilter);
  const { data: previewData } = useGroupMembersQuery(groupId, GROUP_CARD_PREVIEW);

  const contacts = membersData?.pages.flatMap((page) => page.contacts) ?? [];
  const totalAvailableCount = membersData?.pages[0]?.pagination.totalCount ?? 0;
  const hasMore = hasNextPage ?? false;
  const cardPreviewContacts = previewData?.contacts ?? [];
  const groupTotalCount = previewData?.pagination.totalCount ?? totalAvailableCount;

  const {
    allSelected,
    clearSelection,
    excludedIds,
    handleSelectAll,
    handleSelectAllTotal,
    handleSelectOne,
    isAllTotalSelected,
    selectedIds,
    someSelected,
  } = useGroupDetailSelection({ contacts, totalAvailableCount });

  const {
    deleteContact,
    groupCardData,
    handleAddToGroups,
    handleBulkDelete,
    handleBulkRemoveFromGroup,
    handleDeleteGroup,
    handleDuplicateGroup,
    handleEditGroup,
    openMergeModal,
    removeFromGroup,
  } = useGroupDetailActions({
    cardPreviewContacts,
    clearSelection,
    contacts,
    contactsHasMore: hasMore,
    excludedIds,
    groupColor,
    groupEmoji,
    groupId,
    groupLabel,
    groupTotalCount,
    isAllTotalSelected,
    listFilter,
    selectedIds,
  });

  const [columns, setColumns] = useState<ColumnConfig[]>(() => [
    {
      fixed: true,
      icon: columnDefinitions.name.icon,
      key: "name",
      label: columnDefinitions.name.label,
      visible: true,
    },
    {
      icon: columnDefinitions.headline.icon,
      key: "headline",
      label: columnDefinitions.headline.label,
      visible: true,
    },
    {
      icon: columnDefinitions.location.icon,
      key: "location",
      label: columnDefinitions.location.label,
      visible: true,
    },
    {
      icon: columnDefinitions.lastInteraction.icon,
      key: "lastInteraction",
      label: columnDefinitions.lastInteraction.label,
      visible: true,
    },
    {
      icon: <IconBrandLinkedin size={16} />,
      key: "social",
      label: columnDefinitions.social.label,
      visible: true,
    },
  ]);

  useEffect(() => {
    setColumns((prev) =>
      prev.map((col) => ({
        ...col,
        label: columnDefinitions[col.key as keyof typeof columnDefinitions]?.label ?? col.label,
      })),
    );
  }, [columnDefinitions]);

  const deferredColumns = useDeferredValue(columns);
  const visibleColumns = deferredColumns.filter((c) => c.visible);

  const handleSortChange = (order: SortOrder) => {
    const params = new URLSearchParams(searchParams);
    params.set("sort", order);
    router.replace(routeWithQuery(pathname, params));
  };

  const [isSearchPending, startSearchTransition] = useTransition();
  const handleSearchChange = useDebouncedCallback((query: string) => {
    const params = new URLSearchParams(searchParams);
    if (query) {
      params.set("search", query);
    } else {
      params.delete("search");
    }
    startSearchTransition(() => {
      router.replace(routeWithQuery(pathname, params));
    });
  }, DEBOUNCE_MS.search);

  const handleLoadMore = () => {
    if (isFetchingNextPage || !hasMore) {
      return;
    }
    detachPromise(fetchNextPage());
  };
  const bulkSelectionActions: BulkSelectionAction[] = [
    {
      icon: <IconUsersMinus size={16} />,
      key: "removeFromGroup",
      label: tGroupDetail("RemoveFromGroup"),
      onClick: () => handleBulkRemoveFromGroup(),
    },
  ];

  const menuActions: MenuAction[] = [
    {
      icon: <IconUsersMinus size={14} />,
      key: "removeFromGroup",
      label: tGroupDetail("RemoveFromGroup"),
      onClick: removeFromGroup,
    },
  ];

  const handleAddContacts = () => {
    openAddPeopleToGroupModal({
      groupId,
      groupLabel,
    });
  };
  if (!group) {
    return null;
  }

  return (
    <PageWrapper>
      <Stack gap="xl">
        <PageHeader
          backOnClick={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.push(routeAssert(WEBAPP_ROUTES.GROUPS));
            }
          }}
          icon={IconUsersGroup}
          itemActions={{
            actions: [
              {
                desktopMenu: false,
                icon: IconUserPlus,
                key: "addPeople",
                label: tGroupDetail("AddPeopleToGroup"),
                onClick: handleAddContacts,
                phonePlacement: "bar",
              },
              {
                desktopMenu: false,
                icon: IconEdit,
                key: "edit",
                label: tGroups("Edit"),
                onClick: () => handleEditGroup(groupCardData),
                phonePlacement: "bar",
              },
              {
                desktopMenu: false,
                icon: IconCopy,
                key: "duplicate",
                label: tGroups("Duplicate"),
                onClick: () => detachPromise(handleDuplicateGroup(groupCardData)),
                phonePlacement: "bar",
              },
              {
                color: "red",
                desktopMenu: false,
                icon: IconTrash,
                key: "delete",
                label: tCommon("actions.delete"),
                onClick: () => handleDeleteGroup(groupId),
              },
            ],
            menuLabel: tContactsTable("MoreActions"),
            title: groupLabel,
          }}
          primaryAction={{
            icon: IconUserPlus,
            label: tGroupDetail("AddPeopleToGroup"),
            onClick: handleAddContacts,
          }}
          title={tGroupDetail("DetailPageTitle")}
        />

        <GroupCard
          group={groupCardData}
          interactive={false}
          menuVisibleFrom="sm"
          onAddPeople={handleAddContacts}
          onClick={() => {
            // no-op: this card is already on the group detail page
          }}
          onDelete={handleDeleteGroup}
          onDuplicate={handleDuplicateGroup}
          onEdit={handleEditGroup}
        />

        <Paper p="md" radius="md" shadow="sm" withBorder>
          <ContactsTable
            allSelected={allSelected}
            bulkSelectionActions={bulkSelectionActions}
            columnsForMenu={columns}
            contacts={contacts}
            excludedIds={excludedIds}
            hasMore={hasMore}
            isAllTotalSelected={isAllTotalSelected}
            isHeaderShown={true}
            menuActions={menuActions}
            noContactsFound={tGroupDetail("NoContactsFound")}
            noContactsMatchSearch={tGroupDetail("NoContactsMatchSearch")}
            onSearchChange={handleSearchChange}
            onSelectAll={handleSelectAll}
            onSelectAllTotal={hasMore ? handleSelectAllTotal : undefined}
            onSelectOne={handleSelectOne}
            searchDefaultValue={searchDefaultValue}
            searchLoading={isSearchPending}
            selectedIds={selectedIds}
            setColumnsForMenu={setColumns}
            setSortOrderForMenu={handleSortChange}
            showSelection={true}
            someSelected={someSelected}
            sortOrderForMenu={listFilter.sort}
            standardActions={{
              onAddToGroupsOne: (contactId) => handleAddToGroups([contactId]),
              onAddToGroupsSelected: (contactIds) => handleAddToGroups(contactIds),
              onCreateInteractionSelected: (contactIds) => {
                openNewActivityModal({
                  contacts,
                  contactsHasMore: hasMore,
                  initialParticipantIds: contactIds,
                });
              },
              onDeleteOne: deleteContact,
              onDeleteSelected: handleBulkDelete,
              onMergeOne: (contactId) => openMergeModal(contactId),
              onMergeSelected: (leftContactId, rightContactId) =>
                openMergeModal(leftContactId, rightContactId, true),
            }}
            totalCount={totalAvailableCount}
            visibleColumns={visibleColumns}
          />
          <ShellScrollLoadMore
            errorLabel={tPeople("LoadMoreError")}
            fallbackLabel={tPeople("LoadMoreBatch")}
            hasMore={hasMore}
            isFetchingNextPage={isFetchingNextPage}
            isFetchNextPageError={isFetchNextPageError}
            onLoadMore={handleLoadMore}
            retryLabel={tCommon("actions.retry")}
          />
        </Paper>
      </Stack>
    </PageWrapper>
  );
}
