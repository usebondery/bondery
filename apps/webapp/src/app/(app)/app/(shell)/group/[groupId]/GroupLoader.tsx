import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/query/client";
import type { ContactsListFilterParams } from "@/lib/query/contactsListParams";
import { GROUP_MEMBERS_PAGE_SIZE } from "@/lib/query/groupDetailQueryParams";
import { fetchGroupDetail, prefetchGroupMembersInfinite } from "@/lib/query/prefetch";
import { GroupClient } from "./GroupClient";

interface GroupLoaderProps {
  filter: ContactsListFilterParams;
  groupId: string;
}

export async function GroupLoader({ groupId, filter }: GroupLoaderProps) {
  const queryClient = getQueryClient();

  await Promise.all([
    fetchGroupDetail(queryClient, groupId),
    prefetchGroupMembersInfinite(queryClient, groupId, {
      ...filter,
      limit: GROUP_MEMBERS_PAGE_SIZE,
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <GroupClient groupId={groupId} />
    </HydrationBoundary>
  );
}
