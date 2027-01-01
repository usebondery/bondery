"use client";

import type { Tag, UpdateTagInput } from "@bondery/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addContactsToTag,
  addTagToContact,
  createTag,
  deleteTag,
  getTagDetail,
  getTagMembers,
  getTagsList,
  removeContactsFromTag,
  removeTagFromContact,
  updateTag,
} from "@/lib/api/domains/tags";

import type { TagMembersParams, TagsListParams } from "@/lib/api/resources/tags";
import {
  invalidateAllContactTags,
  invalidateContactDomain,
  invalidateContactLists,
  invalidateContactTags,
  invalidateTagDomain,
} from "@/lib/query/invalidation";
import { contactKeys, tagKeys } from "@/lib/query/keys";

export function useTagsListQuery(params?: TagsListParams) {
  const listParams = params ?? { previewLimit: 3 };

  return useQuery({
    queryFn: () => getTagsList(listParams),
    queryKey: tagKeys.list(listParams),
  });
}

export function useTagDetailQuery(tagId: string, enabled = true) {
  return useQuery({
    enabled: enabled && Boolean(tagId),

    queryFn: () => getTagDetail(tagId),
    queryKey: tagKeys.detail(tagId),
  });
}

export function useTagMembersQuery(
  tagId: string,

  params?: TagMembersParams,

  enabled = true,
) {
  return useQuery({
    enabled: enabled && Boolean(tagId),

    queryFn: () => getTagMembers(tagId, params),
    queryKey: tagKeys.members(tagId, params),
  });
}

export function useCreateTagMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createTag,

    onSuccess: async () => {
      await invalidateTagDomain(queryClient);
    },
  });
}

export function useUpdateTagMutation(tagId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (patch: UpdateTagInput) => updateTag(tagId, patch),

    onSuccess: async () => {
      await invalidateTagDomain(queryClient);
    },
  });
}

export function useDeleteTagMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteTag,

    onSuccess: async () => {
      // A person shows the name and the color of the tag too.
      await Promise.all([invalidateTagDomain(queryClient), invalidateAllContactTags(queryClient)]);
    },
  });
}

/** Adds or removes a tag of a contact. The list changes at once, and goes back when it fails. */
export function useToggleContactTagMutation(contactId: string) {
  const queryClient = useQueryClient();
  const queryKey = contactKeys.tags(contactId);
  const mutationKey = [...queryKey, "toggle"];
  const setTag = (tag: Tag, isOn: boolean) => {
    queryClient.setQueryData<Tag[]>(queryKey, (current = []) => {
      const others = current.filter(({ id }) => id !== tag.id);
      return isOn ? [...others, tag] : others;
    });
  };

  return useMutation({
    mutationFn: async ({ isOn, tag }: { isOn: boolean; tag: Tag }) => {
      if (isOn) {
        await addTagToContact(contactId, tag.id);
        return;
      }
      await removeTagFromContact(contactId, tag.id);
    },
    mutationKey,
    onError: (_error, { isOn, tag }) => setTag(tag, !isOn),
    onMutate: async ({ isOn, tag }) => {
      await queryClient.cancelQueries({ queryKey });
      setTag(tag, isOn);
    },
    onSettled: async () => {
      // A refetch between two taps would show the list without the second one.
      if (queryClient.isMutating({ mutationKey }) > 1) {
        return;
      }
      await Promise.all([
        invalidateTagDomain(queryClient),
        invalidateContactTags(queryClient, contactId),
        invalidateContactLists(queryClient),
      ]);
    },
    // One after the other, so two quick taps on a tag reach the server in order.
    scope: { id: mutationKey.join(":") },
  });
}

export function useSyncTagContactsMutation(tagId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      toAdd,

      toRemove,
    }: {
      toAdd: string[];

      toRemove: string[];
    }) => {
      if (toAdd.length > 0) {
        await addContactsToTag(tagId, toAdd);
      }

      if (toRemove.length > 0) {
        await removeContactsFromTag(tagId, toRemove);
      }
    },

    onSuccess: async () => {
      await invalidateTagDomain(queryClient);
    },
  });
}

export function useUpdateTagByIdMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tagId, patch }: { tagId: string; patch: UpdateTagInput }) =>
      updateTag(tagId, patch),

    onSuccess: async () => {
      // A person shows the name and the color of the tag too.
      await Promise.all([invalidateTagDomain(queryClient), invalidateAllContactTags(queryClient)]);
    },
  });
}

export function useSyncTagContactsByIdMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      tagId,

      toAdd,

      toRemove,
    }: {
      tagId: string;

      toAdd: string[];

      toRemove: string[];
    }) => {
      if (toAdd.length > 0) {
        await addContactsToTag(tagId, toAdd);
      }

      if (toRemove.length > 0) {
        await removeContactsFromTag(tagId, toRemove);
      }
    },

    // Also after a failure: the add can succeed before the remove fails.
    onSettled: async () => {
      await Promise.all([
        invalidateTagDomain(queryClient),

        invalidateContactDomain(queryClient),
      ]);
    },
  });
}
