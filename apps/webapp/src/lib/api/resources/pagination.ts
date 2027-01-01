import type { PaginationMeta } from "@bondery/schemas";

interface PaginatedFields {
  pagination?: PaginationMeta;
  totalCount?: unknown;
}

export function normalizePaginatedList<T, K extends string>(
  raw: PaginatedFields & { [P in K]?: T[] },
  key: K,
  fallbackLimit = 50,
): { items: T[]; pagination: PaginationMeta } {
  const items: T[] = raw[key] ?? [];
  const { pagination, totalCount: legacyTotalCount } = raw;

  if (pagination) {
    return { items, pagination };
  }

  const totalCount =
    typeof legacyTotalCount === "number" && Number.isFinite(legacyTotalCount)
      ? legacyTotalCount
      : items.length;

  return {
    items,
    pagination: {
      hasMore: false,
      limit: fallbackLimit,
      offset: 0,
      search: null,
      sort: null,
      totalCount,
    },
  };
}

export type { PaginationMeta } from "@bondery/schemas";
