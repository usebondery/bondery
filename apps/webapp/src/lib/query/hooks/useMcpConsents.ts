"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMcpConsents, revokeMcpConsent } from "@/lib/api/domains/mcpConsents";
import { invalidateMcpConsents } from "@/lib/query/invalidation";
import { settingsKeys } from "@/lib/query/keys";

/** How often to look for a new connection while a person sets one up. */
const CONNECTION_POLL_MS = 5000;

interface McpConsentsQueryOptions {
  /** Look for a new connection every few seconds, and at once when the person comes back. */
  isWatching?: boolean;
}

export function useMcpConsentsQuery({ isWatching = false }: McpConsentsQueryOptions = {}) {
  return useQuery({
    queryFn: getMcpConsents,
    queryKey: settingsKeys.mcpConsents(),
    refetchInterval: isWatching ? CONNECTION_POLL_MS : false,
    refetchOnWindowFocus: isWatching ? "always" : true,
  });
}

export function useRevokeMcpConsentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, stepUpToken }: { id: string; stepUpToken: string }) =>
      revokeMcpConsent(id, stepUpToken),
    onSuccess: async () => {
      await invalidateMcpConsents(queryClient);
    },
  });
}
