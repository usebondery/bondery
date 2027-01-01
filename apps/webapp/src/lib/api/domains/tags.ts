import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { Tag, TagWithCount, UpdateTagInput } from "@bondery/schemas";
import {
  addContactsToTagResponseSchema,
  removeContactsFromTagResponseSchema,
  tagMembersListResponseSchema,
  tagResponseSchema,
  tagsListResponseSchema,
  tagUpdateResponseSchema,
} from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import {
  buildTagDetailPath,
  buildTagMembersPath,
  buildTagsListPath,
  parseTagDetail,
  parseTagMembers,
  parseTagsList,
  type TagMembersParams,
  type TagMembersResult,
  type TagsListParams,
} from "@/lib/api/resources/tags";

export type { TagMembersParams, TagMembersResult, TagsListParams } from "@/lib/api/resources/tags";

export async function getTagsList(params?: TagsListParams): Promise<TagWithCount[]> {
  const raw = await clientApiJson(buildTagsListPath(params), tagsListResponseSchema);
  return parseTagsList(raw);
}

export async function getTagDetail(id: string): Promise<Tag> {
  const raw = await clientApiJson(buildTagDetailPath(id), tagResponseSchema);
  return parseTagDetail(raw);
}

export async function getTagMembers(
  tagId: string,
  params?: TagMembersParams,
): Promise<TagMembersResult> {
  const raw = await clientApiJson(buildTagMembersPath(tagId, params), tagMembersListResponseSchema);
  return parseTagMembers(raw, params?.limit ?? 50);
}

export async function createTag(body: { label: string; color?: string }): Promise<Tag> {
  const raw = await clientApiJson(API_ROUTES.TAGS, tagResponseSchema, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  return parseTagDetail(raw);
}

export async function updateTag(id: string, patch: UpdateTagInput): Promise<Tag> {
  const raw = await clientApiJson(`${API_ROUTES.TAGS}/${id}`, tagUpdateResponseSchema, {
    body: JSON.stringify(patch),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  return parseTagDetail(raw);
}

export async function deleteTag(id: string) {
  await clientApiSend(`${API_ROUTES.TAGS}/${id}`, { method: "DELETE" });
}

export async function addTagToContact(contactId: string, tagId: string) {
  return clientApiJson(`${API_ROUTES.CONTACTS}/${contactId}/tags`, tagResponseSchema, {
    body: JSON.stringify({ tagId }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export async function removeTagFromContact(contactId: string, tagId: string) {
  await clientApiSend(`${API_ROUTES.CONTACTS}/${contactId}/tags/${tagId}`, {
    method: "DELETE",
  });
}

export async function addContactsToTag(tagId: string, contactIds: string[]) {
  return clientApiJson(`${API_ROUTES.TAGS}/${tagId}/contacts`, addContactsToTagResponseSchema, {
    body: JSON.stringify({ personIds: contactIds }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export async function removeContactsFromTag(tagId: string, contactIds: string[]) {
  return clientApiJson(
    `${API_ROUTES.TAGS}/${tagId}/contacts`,
    removeContactsFromTagResponseSchema,
    {
      body: JSON.stringify({ personIds: contactIds }),
      headers: { "Content-Type": "application/json" },
      method: "DELETE",
    },
  );
}
