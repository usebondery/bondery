import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { CreateGroupInput, Group, UpdateGroupInput } from "@bondery/schemas";
import {
  addContactsToGroupResponseSchema,
  groupContactsListResponseSchema,
  groupResponseSchema,
  groupsListResponseSchema,
  removeGroupMembersResponseSchema,
} from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import { BULK_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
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

export type {
  GroupMembersParams,
  GroupMembersResult,
  GroupsListParams,
  GroupsListResult,
} from "@/lib/api/resources/groups";

export async function getGroupsList(params?: GroupsListParams): Promise<GroupsListResult> {
  const raw = await clientApiJson(buildGroupsListPath(params), groupsListResponseSchema);
  return normalizeGroupsList(raw);
}

export async function getGroupDetail(id: string): Promise<Group> {
  const raw = await clientApiJson(buildGroupDetailPath(id), groupResponseSchema);
  return parseGroupDetail(raw);
}

export async function getGroupMembers(
  groupId: string,
  params?: GroupMembersParams,
): Promise<GroupMembersResult> {
  const raw = await clientApiJson(
    buildGroupMembersPath(groupId, params),
    groupContactsListResponseSchema,
  );
  return parseGroupMembers(raw, params?.limit ?? 50);
}

export async function createGroup(input: CreateGroupInput): Promise<Group> {
  const raw = await clientApiJson(API_ROUTES.GROUPS, groupResponseSchema, {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  return parseGroupDetail(raw);
}

export async function updateGroup(id: string, patch: UpdateGroupInput): Promise<Group> {
  const raw = await clientApiJson(`${API_ROUTES.GROUPS}/${id}`, groupResponseSchema, {
    body: JSON.stringify(patch),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  return parseGroupDetail(raw);
}

export async function deleteGroup(id: string) {
  await clientApiSend(`${API_ROUTES.GROUPS}/${id}`, { method: "DELETE" });
}

export type RemoveContactsFromGroupInput =
  | string[]
  | {
      memberFilter: { search?: string; sort?: string };
      excludePersonIds?: string[];
    };

export async function addContactsToGroup(
  groupId: string,
  contactIds: string[],
): Promise<{ addedCount?: number; skippedCount?: number }> {
  return clientApiJson(
    `${API_ROUTES.GROUPS}/${groupId}/contacts`,
    addContactsToGroupResponseSchema,
    {
      body: JSON.stringify({ personIds: contactIds }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: BULK_TIMEOUT_MS },
  );
}

export async function removeContactsFromGroup(
  groupId: string,
  input: RemoveContactsFromGroupInput,
): Promise<{ removedCount?: number }> {
  const body = Array.isArray(input) ? { personIds: input } : input;
  return clientApiJson(
    `${API_ROUTES.GROUPS}/${groupId}/contacts`,
    removeGroupMembersResponseSchema,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "DELETE",
    },
    { timeoutMs: BULK_TIMEOUT_MS },
  );
}

export async function duplicateGroup(
  sourceGroupId: string,
  input: CreateGroupInput,
): Promise<Group> {
  const members = await getGroupMembers(sourceGroupId, { limit: 200, offset: 0 });
  const created = await createGroup(input);

  const contactIds = members.contacts
    .map((contact) => contact.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);

  if (contactIds.length > 0) {
    await addContactsToGroup(created.id, contactIds);
  }

  return created;
}
