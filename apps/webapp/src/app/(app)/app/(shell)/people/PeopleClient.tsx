// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { formatContactName } from "@bondery/helpers/contact";
import { parseTagIdsQueryParam, TAG_IDS_QUERY_PARAM } from "@bondery/helpers/globals/webapp-query";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import { Button, Paper, Stack, Text } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconBrandLinkedin,
  IconBriefcase,
  IconClock,
  IconId,
  IconMapPin,
  IconShare,
  IconUser,
  IconUserCircle,
} from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import ContactsTable, {
  type ColumnConfig,
  type SortOrder,
} from "@/components/contacts/ContactsTableV2";
import { openDeleteContactModal } from "@/components/contacts/openDeleteContactModal";
import { openDeleteContactsModal } from "@/components/contacts/openDeleteContactsModal";
import { useBatchEnrichFromLinkedIn } from "@/components/extension/useBatchEnrichFromLinkedIn";
import { ShellScrollLoadMore } from "@/components/shell/ShellScrollLoadMore";
import { useResponsiveColumns } from "@/hooks/useResponsiveColumns";
import { downloadContactVcard } from "@/lib/api/domains/contacts";
import { searchContactsPage } from "@/lib/contacts/searchContacts";
import { setClientCookie } from "@/lib/cookies/client";
import { COLUMN_VISIBILITY_COOKIE } from "@/lib/cookies/constants";
import {
  useCommonTranslations,
  useContactActionMenuTranslations,
  useEnrichFromLinkedInTranslations,
  usePeoplePageTranslations,
  useShareContactModalTranslations,
} from "@/lib/i18n/generated/hooks";
import { useContactsTableCopy } from "@/lib/i18n/useContactsTableCopy";
import { routeWithQuery } from "@/lib/navigation/route/query";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { parseContactsListParams } from "@/lib/query/contactsListParams";
import { useContactsInfiniteQuery } from "@/lib/query/hooks/useContacts";
import { TagFilterSelect } from "./components/chrome/TagFilterSelect";
import { openAddPeopleToGroupSelectionModal } from "./components/modals/openAddPeopleToGroupSelectionModal";
import { openMergeWithModal } from "./components/modals/openMergeWithModal";
import { openShareContactModal } from "./components/modals/openShareContactModal";
import styles from "./PeopleClient.module.css";

const DEFAULT_COLUMN_KEYS = ["name", "headline", "location", "lastInteraction", "social"] as const;

/**
 * Merges saved visibility preferences into the default column list.
 * Columns not present in saved data use their code defaults, so new columns
 * added in a future deploy always appear correctly.
 */
function applyColumnVisibility(
  saved: { key: string; visible: boolean }[] | undefined,
  labels: Record<string, string>,
): Omit<ColumnConfig, "icon">[] {
  const defaults: Omit<ColumnConfig, "icon">[] = DEFAULT_COLUMN_KEYS.map((key) => ({
    fixed: key === "name",
    key,
    label: labels[key] ?? key,
    visible: true,
  }));
  if (!saved) {
    return defaults;
  }
  const savedMap = new Map(saved.map((e) => [e.key, e.visible]));
  const merged: Omit<ColumnConfig, "icon">[] = [];
  for (const col of defaults) {
    const visible = savedMap.get(col.key);
    merged.push(visible === undefined ? col : { ...col, visible });
  }
  return merged;
}

/**
 * Writes column visibility to a cookie so it can be read server-side on the
 * next request, preventing a layout shift from client-only state rehydration.
 */
async function saveColumnsToCookie(columns: ColumnConfig[]): Promise<void> {
  try {
    const value = encodeURIComponent(
      JSON.stringify(columns.map(({ key, visible }) => ({ key, visible }))),
    );
    await setClientCookie(COLUMN_VISIBILITY_COOKIE, value);
  } catch {
    // Cookie writes can fail in restrictive environments — fail silently
  }
}

interface PeopleClientProps {
  /** Column visibility preferences resolved server-side from the cookie. */
  savedColumnVisibility?: { key: string; visible: boolean }[];
}

export function PeopleClient({ savedColumnVisibility }: PeopleClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const t = usePeoplePageTranslations();
  const tCommon = useCommonTranslations();
  const { columnDefinitions } = useContactsTableCopy();
  const tShare = useShareContactModalTranslations();
  const tEnrich = useEnrichFromLinkedInTranslations();
  const tActions = useContactActionMenuTranslations();
  const { startForPerson } = useBatchEnrichFromLinkedIn();
  const listFilter = parseContactsListParams({
    search: searchParams.get("search") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
    tagIds: parseTagIdsQueryParam(searchParams.getAll(TAG_IDS_QUERY_PARAM)),
  });
  const searchDefaultValue = listFilter.search ?? "";

  const { data, fetchNextPage, hasNextPage, isFetchNextPageError, isFetching, isFetchingNextPage } =
    useContactsInfiniteQuery(listFilter);

  const contacts = data?.pages.flatMap((page) => page.contacts) ?? [];
  const totalAvailableCount = data?.pages[0]?.pagination.totalCount ?? 0;
  const hasMore = data?.pages.at(-1)?.pagination.hasMore ?? false;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isAllTotalSelected, setIsAllTotalSelected] = useState(false);
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  const columnLabels = Object.fromEntries(
    DEFAULT_COLUMN_KEYS.map((key) => [key, columnDefinitions[key].label]),
  );

  // Icons are stable references — defined inline so they can be merged with
  // server-resolved prefs (the cookie carries only key + visible, not JSX).
  const columnIcons: Record<string, React.ReactNode> = {
    headline: <IconBriefcase size={16} />,
    lastInteraction: <IconClock size={16} />,
    location: <IconMapPin size={16} />,
    name: <IconUser size={16} />,
    social: <IconUserCircle size={16} />,
  };

  // Initial state is derived from the server-resolved cookie prop so the server
  // HTML already has the correct columns — no mount-time localStorage read,
  // no layout shift.
  const [columns, setColumns] = useState<ColumnConfig[]>(() => {
    const nextColumns: ColumnConfig[] = [];
    for (const col of applyColumnVisibility(savedColumnVisibility, columnLabels)) {
      nextColumns.push({
        ...col,
        icon: columnIcons[col.key],
      });
    }
    return nextColumns;
  });

  useEffect(() => {
    setColumns((prev) =>
      prev.map((col) => ({ ...col, label: columnLabels[col.key] ?? col.label })),
    );
  }, [columnLabels]);

  // Defer the columns update to prevent UI freezing when toggling visibility
  const { effectiveColumns, onColumnsChange } = useResponsiveColumns(paperRef, columns);

  // Wrapper passed to ContactsTable so both user-state and pinned-keys stay in sync
  const handleColumnsMenuChange: React.Dispatch<React.SetStateAction<ColumnConfig[]>> = (
    action,
  ) => {
    setColumns((prev) => {
      const nextColumns = typeof action === "function" ? action(prev) : action;
      onColumnsChange(nextColumns);
      // Write to cookie so the server can render the correct columns on the next
      // request, eliminating layout shift from client-only rehydration.
      detachPromise(saveColumnsToCookie(nextColumns));
      return nextColumns;
    });
  };

  useEffect(() => {
    setSelectedIds(new Set());
    setIsAllTotalSelected(false);
    setExcludedIds(new Set());
    setLastSelectedIndex(null);
  }, []);

  // Handle search: debounce the URL update so the server is only re-fetched
  // after the user pauses, while DataTable keeps the input responsive locally.
  const [isSearchPending, startSearchTransition] = useTransition();
  const handleSearch = useDebouncedCallback((query: string) => {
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
  /** Shows everyone again. The pending search must not write the old tags back to the URL. */
  const handleResetFilters = (clearSearch: () => void) => {
    clearSearch();
    handleSearch.cancel();
    const params = new URLSearchParams(searchParams);
    params.delete("search");
    params.delete(TAG_IDS_QUERY_PARAM);
    router.replace(routeWithQuery(pathname, params));
  };
  const handleSort = (order: SortOrder) => {
    const params = new URLSearchParams(searchParams);
    params.set("sort", order);
    router.replace(routeWithQuery(pathname, params));
  };

  const handleDeleteContact = (contactId: string) => {
    const targetContact = contacts.find((contact) => contact.id === contactId);

    const contactName = targetContact ? formatContactName(targetContact) : t("ThisContactFallback");

    openDeleteContactModal({
      contactId,
      contactName,
      onDeleted: async () => {
        setSelectedIds(new Set());
      },
    });
  };

  const handleAddToGroup = (personIds: string[]) => {
    if (personIds.length === 0) {
      return;
    }

    openAddPeopleToGroupSelectionModal({ personIds });
  };

  const openMergeModal = (leftPersonId: string, rightPersonId?: string, lockBoth?: boolean) => {
    openMergeWithModal({
      contacts,
      contactsHasMore: hasMore,
      disableLeftPicker: true,
      disableRightPicker: Boolean(lockBoth),
      leftPersonId,
      onSearch: searchContactsPage,
      rightPersonId,
    });
  };

  const handleClearSelection = () => {
    setIsAllTotalSelected(false);
    setExcludedIds(new Set());
    setSelectedIds(new Set());
  };

  const handleSelectAll = () => {
    if (isAllTotalSelected || allSelected) {
      handleClearSelection();
    } else {
      setSelectedIds(new Set(contacts.map((c) => c.id)));
    }
  };
  const handleSelectOne = (id: string, options?: { shiftKey?: boolean; index?: number }) => {
    const currentIndex = options?.index ?? contacts.findIndex((contact) => contact.id === id);

    if (isAllTotalSelected) {
      const newExcluded = new Set(excludedIds);
      if (newExcluded.has(id)) {
        newExcluded.delete(id);
      } else {
        newExcluded.add(id);
      }
      if (newExcluded.size >= totalAvailableCount) {
        setIsAllTotalSelected(false);
        setExcludedIds(new Set());
        setSelectedIds(new Set());
      } else {
        setExcludedIds(newExcluded);
      }
      if (currentIndex >= 0) {
        setLastSelectedIndex(currentIndex);
      }
      return;
    }

    if (options?.shiftKey && lastSelectedIndex !== null && currentIndex >= 0) {
      const shouldSelect = !selectedIds.has(id);
      const start = Math.min(lastSelectedIndex, currentIndex);
      const end = Math.max(lastSelectedIndex, currentIndex);
      const rangeIds = contacts.slice(start, end + 1).map((contact) => contact.id);

      const newSelected = new Set(selectedIds);

      if (shouldSelect) {
        for (const rangeId of rangeIds) {
          newSelected.add(rangeId);
        }
      } else {
        for (const rangeId of rangeIds) {
          newSelected.delete(rangeId);
        }
      }

      setSelectedIds(newSelected);
      setLastSelectedIndex(currentIndex);
      return;
    }

    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);

    if (currentIndex >= 0) {
      setLastSelectedIndex(currentIndex);
    }
  };

  const handleLoadMore = () => {
    if (isFetchingNextPage || !hasNextPage) {
      return;
    }
    detachPromise(fetchNextPage());
  };

  const handleDeleteSelected = (ids: string[]) => {
    openDeleteContactsModal({
      contactIds: isAllTotalSelected ? [] : ids,
      filterPayload: isAllTotalSelected
        ? {
            excludeIds: Array.from(excludedIds),
            filter: {
              search: listFilter.search,
              sort: listFilter.sort,
              ...(listFilter.tagIds ? { tagIds: listFilter.tagIds } : {}),
            },
          }
        : undefined,
      onDeleted: async () => {
        setIsAllTotalSelected(false);
        setExcludedIds(new Set());
        setSelectedIds(new Set());
      },
    });
  };

  /** Instant: flip the sentinel flag — no network call. */
  const handleSelectAllTotal = () => {
    setIsAllTotalSelected(true);
    setExcludedIds(new Set());
    // Keep selectedIds as-is; DataTable will use allTotalSelected for rendering.
  };
  const allSelected = isAllTotalSelected
    ? contacts.length > 0 && contacts.every((c) => !excludedIds.has(c.id))
    : contacts.length > 0 && contacts.every((c) => selectedIds.has(c.id));
  const someSelected = isAllTotalSelected
    ? !allSelected && excludedIds.size < totalAvailableCount
    : !allSelected && selectedIds.size > 0;

  if (!data) {
    return null;
  }

  return (
    <Paper
      className={styles["surface"]}
      p={{ base: 0, sm: "md" }}
      radius="md"
      ref={paperRef}
      shadow="sm"
      withBorder
    >
      <ContactsTable
        allSelected={allSelected}
        columnsForMenu={effectiveColumns}
        contacts={contacts}
        excludedIds={excludedIds}
        hasMore={hasMore}
        isAllTotalSelected={isAllTotalSelected}
        isHeaderShown={true}
        menuActions={[
          {
            icon: <IconShare size={16} />,
            key: "share",
            label: tShare("ActionLabelMenu"),
            onClick: (contactId) => {
              const contact = contacts.find((c) => c.id === contactId);
              if (contact) {
                openShareContactModal({ contact });
              }
            },
          },
          {
            icon: <IconId size={16} />,
            key: "download-vcard",
            label: tActions("DownloadVCard"),
            onClick: async (contactId) => {
              try {
                const response = await downloadContactVcard(contactId);
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                const contact = contacts.find((c) => c.id === contactId);
                const firstName = contact?.firstName || "contact";
                const lastName = contact?.lastName || "";
                a.download = lastName ? `${firstName}_${lastName}.vcf` : `${firstName}.vcf`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                notifications.show(
                  successNotificationTemplate({
                    reason: "invisible",
                    title: tActions("ExportSuccessDescription"),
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
            },
          },
          {
            icon: <IconBrandLinkedin size={16} />,
            key: "enrich-linkedin",
            label: tEnrich("MenuLabel"),
            onClick: (contactId) => {
              const contact = contacts.find((c) => c.id === contactId);
              detachPromise(startForPerson(contactId, contact?.linkedin));
            },
          },
        ]}
        noContactsFound={t("NoPeopleFound")}
        noContactsMatchSearch={t("NoPeopleFound")}
        onClearSelection={handleClearSelection}
        onSearchChange={handleSearch}
        onSelectAll={handleSelectAll}
        onSelectAllTotal={handleSelectAllTotal}
        onSelectOne={handleSelectOne}
        phoneList={{
          renderEmptyState: ({ clearSearch }) => (
            <Stack align="center" gap="md" py="xl">
              <Text c="dimmed">{t("NoPeopleFound")}</Text>
              <Button onClick={() => handleResetFilters(clearSearch)} variant="default">
                {t("ResetFilters")}
              </Button>
            </Stack>
          ),
        }}
        searchDefaultValue={searchDefaultValue}
        searchLoading={isSearchPending || (isFetching && !isFetchingNextPage)}
        selectedIds={selectedIds}
        setColumnsForMenu={handleColumnsMenuChange}
        setSortOrderForMenu={handleSort}
        showSelection={true}
        someSelected={someSelected}
        sortOrderForMenu={listFilter.sort}
        standardActions={{
          mergeDisabledTooltip: tActions("CannotMergeMyself"),
          onAddToGroupsOne: (contactId) => handleAddToGroup([contactId]),
          onAddToGroupsSelected: (contactIds) => handleAddToGroup(contactIds),
          onCreateInteractionSelected: (contactIds) => {
            openNewActivityModal({
              contacts,
              contactsHasMore: hasMore,
              initialParticipantIds: contactIds,
            });
          },
          onDeleteOne: handleDeleteContact,
          onDeleteSelected: handleDeleteSelected,
          onMergeOne: (contactId) => openMergeModal(contactId),
          onMergeSelected: (leftContactId, rightContactId) =>
            openMergeModal(leftContactId, rightContactId, true),
        }}
        toolbarExtra={<TagFilterSelect />}
        totalCount={totalAvailableCount}
        visibleColumns={effectiveColumns}
      />
      <ShellScrollLoadMore
        errorLabel={t("LoadMoreError")}
        fallbackLabel={t("LoadMoreBatch")}
        hasMore={hasMore}
        isFetchingNextPage={isFetchingNextPage}
        isFetchNextPageError={isFetchNextPageError}
        onLoadMore={handleLoadMore}
        retryLabel={tCommon("actions.retry")}
      />
    </Paper>
  );
}
