// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { Stack } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import {
  IconBrandLinkedin,
  IconCopy,
  IconEdit,
  IconPlus,
  IconTrash,
  IconUserPlus,
  IconUsersMinus,
} from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useState, useTransition } from "react";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import { ContactsTableCard } from "@/components/contacts/ContactsTableCard";
import ContactsTable, {
  type BulkSelectionAction,
  type ColumnConfig,
  type MenuAction,
  type SortOrder,
} from "@/components/contacts/ContactsTableV2";
import { useContactsSelection } from "@/components/contacts/hooks/useContactsSelection";
import { EmptyState } from "@/components/shell/message/EmptyState";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { ShellScrollLoadMore } from "@/components/shell/ShellScrollLoadMore";
import { usePatchDocumentTitle } from "@/lib/documentTitle";
import {
  useCommonTranslations,
  useContactsTableTranslations,
  useEmptyPageTranslations,
  useGroupDetailPageTranslations,
  useGroupsPageTranslations,
  usePeoplePageTranslations,
} from "@/lib/i18n/generated/hooks";
import { useContactsTableCopy } from "@/lib/i18n/useContactsTableCopy";
import { routeAssert } from "@/lib/navigation/route/assert";
import { routeWithQuery } from "@/lib/navigation/route/query";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { parseContactsListParams } from "@/lib/query/contactsListParams";
import { useGroupDetailQuery, useGroupMembersInfiniteQuery } from "@/lib/query/hooks/useGroups";
import { openAddPeopleToGroupModal } from "../../groups/components/openAddPeopleToGroupModal";
import { openShareContactModal } from "../../people/components/modals/openShareContactModal";
import { GroupHeader } from "./components/GroupHeader";
import { useGroupDetailActions } from "./hooks/useGroupDetailActions";

interface GroupClientProps {
  groupId: string;
}

export function GroupClient({ groupId }: GroupClientProps) {
  const tGroupDetail = useGroupDetailPageTranslations();
  const tGroups = useGroupsPageTranslations();
  const tContactsTable = useContactsTableTranslations();
  const tPeople = usePeoplePageTranslations();
  const tCommon = useCommonTranslations();
  const tEmpty = useEmptyPageTranslations();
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

  const {
    data: membersData,
    fetchNextPage,
    hasNextPage,
    isFetchNextPageError,
    isFetchingNextPage,
  } = useGroupMembersInfiniteQuery(groupId, listFilter);

  const contacts = membersData?.pages.flatMap((page) => page.contacts) ?? [];
  const totalAvailableCount = membersData?.pages[0]?.pagination.totalCount ?? 0;
  const hasMore = hasNextPage ?? false;
  const isEmpty = membersData !== undefined && contacts.length === 0 && !listFilter.search;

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
  } = useContactsSelection({
    rowIds: contacts.map((contact) => contact.id),
    totalCount: totalAvailableCount,
  });

  const {
    deleteContact,
    handleAddToGroups,
    handleBulkDelete,
    handleBulkRemoveFromGroup,
    handleDeleteGroup,
    handleDuplicateGroup,
    handleEditGroup,
    openMergeModal,
    removeFromGroup,
  } = useGroupDetailActions({
    clearSelection,
    contacts,
    contactsHasMore: hasMore,
    excludedIds,
    group,
    groupId,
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
        <GroupHeader
          group={group}
          itemActions={{
            actions: [
              {
                desktopMenu: false,
                icon: IconUserPlus,
                key: "addPeople",
                label: tGroups("AddGroupModal.AddPeople"),
                onClick: handleAddContacts,
                phonePlacement: "bar",
              },
              {
                icon: IconEdit,
                key: "edit",
                label: tGroups("Edit"),
                onClick: () => handleEditGroup(),
                phonePlacement: "bar",
              },
              {
                icon: IconCopy,
                key: "duplicate",
                label: tGroups("Duplicate"),
                onClick: () => detachPromise(handleDuplicateGroup()),
                phonePlacement: "bar",
              },
              {
                color: "red",
                icon: IconTrash,
                key: "delete",
                label: tCommon("actions.delete"),
                onClick: handleDeleteGroup,
              },
            ],
            menuLabel: tContactsTable("MoreActions"),
            title: groupLabel,
          }}
          onBack={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.push(routeAssert(WEBAPP_ROUTES.GROUPS));
            }
          }}
          primaryAction={{
            icon: IconPlus,
            label: tGroups("AddGroupModal.AddPeople"),
            onClick: handleAddContacts,
          }}
        />

        {isEmpty ? (
          <EmptyState
            action={{
              icon: IconUserPlus,
              label: tGroups("AddGroupModal.AddPeople"),
              onClick: handleAddContacts,
            }}
            art="members"
            text={tEmpty("MembersText")}
            title={tEmpty("MembersTitle")}
          />
        ) : (
          <ContactsTableCard>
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
              onClearSelection={clearSelection}
              onSearchChange={handleSearchChange}
              onSelectAll={handleSelectAll}
              onSelectAllTotal={handleSelectAllTotal}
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
                onShare: (contactId) => openShareContactModal({ contactId }),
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
          </ContactsTableCard>
        )}
      </Stack>
    </PageWrapper>
  );
}
