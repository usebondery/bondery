import type { PhoneListOptions } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import type { ReactNode } from "react";
import type { ColumnKey, SortOrder } from "@/lib/contacts/table-types";

export type { ColumnKey, SortOrder } from "@/lib/contacts/table-types";

export type ContactTableRow = Contact & { _rowKey?: string; _addressType?: string };

export interface ColumnConfig {
  fixed?: boolean;
  hideHeader?: boolean;
  icon?: ReactNode;
  key: ColumnKey;
  label: string;
  visible: boolean;
}

export interface MenuAction {
  color?: string;
  disabled?: (contact: Contact) => boolean;
  disabledTooltip?: string;
  icon: ReactNode;
  key: string;
  label: string;
  onClick: (contactId: string) => void;
}

export interface BulkSelectionAction {
  color?: string;
  disabled?: boolean;
  disabledTooltip?: string;
  icon: ReactNode;
  key: string;
  label: string;
  loading?: boolean;
  onClick: (selectedIds: Set<string>) => void;
  /** Where a phone shows the action. Default `menu`: behind the three-dot button. */
  phonePlacement?: "bar" | "menu";
  variant?: "filled" | "light" | "outline" | "subtle" | "default";
}

export interface StandardContactActions {
  addToGroupsBulkLabel?: string;
  addToGroupsMenuLabel?: string;
  deleteBulkLabel?: string;
  deleteDisabledTooltip?: string;
  deleteMenuLabel?: string;
  isDeleteSelectedLoading?: boolean;
  mergeBulkLabel?: string;
  mergeDisabledTooltip?: string;
  mergeMenuLabel?: string;
  onAddToGroupsOne?: (contactId: string) => void;
  onAddToGroupsSelected?: (contactIds: string[]) => void;
  onCreateInteractionSelected?: (contactIds: string[]) => void;
  onDeleteOne?: (contactId: string) => void;
  onDeleteSelected?: (contactIds: string[]) => void;
  onMergeOne?: (contactId: string) => void;
  onMergeSelected?: (leftContactId: string, rightContactId: string) => void;
  /** Shares one person, from the row menu or for a selection of one. */
  onShare?: (contactId: string) => void;
}

export type PhoneDetailField = "headline" | "location";

export interface ContactsTableV2Props {
  allSelected?: boolean;
  bulkSelectionActions?: BulkSelectionAction[];
  columnsForMenu?: ColumnConfig[];
  contacts: Contact[];
  disableNameLink?: boolean;
  excludedIds?: Set<string>;
  hasMore?: boolean;
  headerStickyTop?: number;
  isAllTotalSelected?: boolean;
  isHeaderShown?: boolean;
  menuActions?: MenuAction[];
  noContactsFound: string;
  noContactsMatchSearch: string;
  nonSelectableIds?: Set<string>;
  nonSelectableTooltip?: string;
  /** Removes every selection, for Done and Clear selection in the phone list. */
  onClearSelection?: () => void;
  onSearchChange?: (value: string) => void;
  onSelectAll?: () => void;
  onSelectAllTotal?: () => void;
  onSelectOne?: (id: string, options?: { shiftKey?: boolean; index?: number }) => void;
  /** Second line of a person in the phone list: the first of these that the person has. */
  phoneDetailFields?: readonly PhoneDetailField[];
  renderLocationCell?: (contact: Contact) => ReactNode;
  /** Shown on a phone when nobody matches. Defaults to the message of the table. */
  renderPhoneEmptyState?: PhoneListOptions<Contact>["renderEmptyState"];
  searchDefaultValue?: string;
  searchLoading?: boolean;
  /** Defaults to ContactsTable.SearchPlaceholder when omitted. */
  searchPlaceholder?: string;
  searchValue?: string;
  selectedIds?: Set<string>;
  setColumnsForMenu?: React.Dispatch<React.SetStateAction<ColumnConfig[]>>;
  setSortOrderForMenu?: (order: SortOrder) => void;
  showSelection?: boolean;
  someSelected?: boolean;
  /** Sort orders on offer. Defaults to all of them. */
  sortKeys?: readonly SortOrder[];
  sortOrderForMenu?: SortOrder;
  standardActions?: StandardContactActions;
  /** Rendered in the table toolbar after search. */
  toolbarExtra?: ReactNode;
  totalCount?: number;
  visibleColumns: ColumnKey[] | ColumnConfig[];
}
