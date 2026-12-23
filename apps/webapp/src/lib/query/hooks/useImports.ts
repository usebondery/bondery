"use client";

import type {
  InstagramImportCommitRequest,
  LinkedInImportCommitRequest,
  ThunderbirdImportCommitRequest,
  VCardImportCommitRequest,
} from "@bondery/schemas";
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { importBonderyExportZip } from "@/lib/api/domains/bondery-import";
import {
  commitInstagramImport,
  commitLinkedInImport,
  commitThunderbirdImport,
  commitVCardImport,
  parseInstagramImport,
  parseLinkedInImport,
  parseThunderbirdImport,
  parseVCardImport,
} from "@/lib/api/domains/imports";
import { invalidateAfterImport } from "@/lib/query/invalidation";

type CommitInput<T> = {
  body: T;
  /** When false, skip cache invalidation (for intermediate import batches). */
  finalize?: boolean;
};

async function afterImportCommit(queryClient: QueryClient) {
  await invalidateAfterImport(queryClient);
}

export function useParseVCardImportMutation() {
  return useMutation({ mutationFn: parseVCardImport });
}

export function useCommitVCardImportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ body }: CommitInput<VCardImportCommitRequest>) => commitVCardImport(body),
    onSuccess: async (_data, { finalize = true }) => {
      if (finalize) {
        await afterImportCommit(queryClient);
      }
    },
  });
}

export function useParseThunderbirdImportMutation() {
  return useMutation({ mutationFn: parseThunderbirdImport });
}

export function useCommitThunderbirdImportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ body }: CommitInput<ThunderbirdImportCommitRequest>) =>
      commitThunderbirdImport(body),
    onSuccess: async (_data, { finalize = true }) => {
      if (finalize) {
        await afterImportCommit(queryClient);
      }
    },
  });
}

export function useParseLinkedInImportMutation() {
  return useMutation({ mutationFn: parseLinkedInImport });
}

export function useCommitLinkedInImportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ body }: CommitInput<LinkedInImportCommitRequest>) => commitLinkedInImport(body),
    onSuccess: async (_data, { finalize = true }) => {
      if (finalize) {
        await afterImportCommit(queryClient);
      }
    },
  });
}

export function useParseInstagramImportMutation() {
  return useMutation({ mutationFn: parseInstagramImport });
}

export function useCommitInstagramImportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ body }: CommitInput<InstagramImportCommitRequest>) =>
      commitInstagramImport(body),
    onSuccess: async (_data, { finalize = true }) => {
      if (finalize) {
        await afterImportCommit(queryClient);
      }
    },
  });
}

export function useImportBonderyExportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ formData, signal }: { formData: FormData; signal?: AbortSignal }) =>
      importBonderyExportZip(formData, { signal }),
    onSuccess: async () => {
      await afterImportCommit(queryClient);
    },
  });
}
