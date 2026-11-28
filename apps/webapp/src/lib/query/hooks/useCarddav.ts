"use client";

import type { CarddavSettings } from "@bondery/schemas";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCarddavDevice,
  deleteCarddavDevice,
  disconnectAllCarddavDevices,
  getCarddavSettings,
  renameCarddavDevice,
  resumeCarddavDevice,
  rotateCarddavDevice,
} from "@/lib/api/domains/carddav";
import { invalidateCarddav } from "@/lib/query/invalidation";
import { settingsKeys } from "@/lib/query/keys";

/**
 * Garbage-collection time for the create and rotate mutations. Their result holds the device password.
 * With `gcTime: 0` React Query drops the result as soon as no component observes it, so the
 * password is never kept in the mutation cache. The app does not persist queries.
 */
const SECRET_RESULT_GC_TIME_MS = 0;

interface CarddavQueryOptions {
  enabled?: boolean;
  /** Poll interval in ms, or a function that returns it or `false` to stop. */
  refetchInterval?: number | false | ((data: CarddavSettings | undefined) => number | false);
}

export function useCarddavQuery({ enabled = true, refetchInterval }: CarddavQueryOptions = {}) {
  return useQuery({
    enabled,
    queryFn: getCarddavSettings,
    queryKey: settingsKeys.carddav(),
    refetchInterval:
      typeof refetchInterval === "function"
        ? (query) => refetchInterval(query.state.data)
        : refetchInterval,
  });
}

export function useCreateCarddavDeviceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    gcTime: SECRET_RESULT_GC_TIME_MS,
    mutationFn: ({ name, stepUpToken }: { name: string; stepUpToken: string }) =>
      createCarddavDevice({ name }, stepUpToken),
    onSuccess: async () => {
      await invalidateCarddav(queryClient);
    },
  });
}

export function useRotateCarddavDeviceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    gcTime: SECRET_RESULT_GC_TIME_MS,
    mutationFn: ({ id, stepUpToken }: { id: string; stepUpToken: string }) =>
      rotateCarddavDevice(id, stepUpToken),
    onSuccess: async () => {
      await invalidateCarddav(queryClient);
    },
  });
}

export function useRenameCarddavDeviceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameCarddavDevice(id, { name }),
    onSuccess: async () => {
      await invalidateCarddav(queryClient);
    },
  });
}

export function useDeleteCarddavDeviceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, stepUpToken }: { id: string; stepUpToken: string }) =>
      deleteCarddavDevice(id, stepUpToken),
    onSuccess: async () => {
      await invalidateCarddav(queryClient);
    },
  });
}

export function useResumeCarddavDeviceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => resumeCarddavDevice(id),
    onSuccess: async () => {
      await invalidateCarddav(queryClient);
    },
  });
}

export function useDisconnectAllCarddavMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (stepUpToken: string) => disconnectAllCarddavDevices(stepUpToken),
    onSuccess: async () => {
      await invalidateCarddav(queryClient);
    },
  });
}
