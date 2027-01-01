import "server-only";

import type { Group } from "@bondery/schemas";
import {
  groupContactsListResponseSchema,
  groupResponseSchema,
  groupsListResponseSchema,
} from "@bondery/schemas";

import {
  buildGroupDetailPath,
  buildGroupMembersPath,
  buildGroupsListPath,
  type GroupMembersParams,
  type GroupMembersResult,
  type GroupsListParams,
  type GroupsListResult,
  normalizeGroupsList,
  parseGroupDetail,
  parseGroupMembers,
} from "@/lib/api/resources/groups";

import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type GroupReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const GROUPS_TAG = { next: { tags: ["groups"] } } satisfies ServerApiFetchOptions;

export async function getGroupsListServer(
  params?: GroupsListParams,

  options: GroupReadOptions = {},
): Promise<GroupsListResult> {
  const raw = await serverApiJson(
    buildGroupsListPath(params),
    groupsListResponseSchema,

    undefined,

    { ...GROUPS_TAG, ...options },
  );

  return normalizeGroupsList(raw);
}

export async function getGroupDetailServer(
  id: string,

  options: GroupReadOptions = {},
): Promise<Group> {
  const raw = await serverApiJson(
    buildGroupDetailPath(id),
    groupResponseSchema,

    undefined,

    { ...GROUPS_TAG, ...options },
  );

  return parseGroupDetail(raw);
}

export async function getGroupMembersServer(
  groupId: string,

  params?: GroupMembersParams,

  options: GroupReadOptions = {},
): Promise<GroupMembersResult> {
  const raw = await serverApiJson(
    buildGroupMembersPath(groupId, params),
    groupContactsListResponseSchema,

    undefined,

    { next: { tags: ["groups", "contacts"] }, ...options },
  );

  return parseGroupMembers(raw, params?.limit ?? 50);
}
