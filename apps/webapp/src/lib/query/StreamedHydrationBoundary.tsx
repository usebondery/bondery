"use client";

import { type DehydratedState, HydrationBoundary, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { hydratePendingQueries } from "./hydratePendingQueries";

interface StreamedHydrationBoundaryProps {
  children: ReactNode;
  state: DehydratedState;
}

/**
 * `HydrationBoundary` for a streamed page that shares queries with the shell, such as Settings.
 * The first browser render matches the server even when the shell asked for the data first.
 */
export function StreamedHydrationBoundary({ children, state }: StreamedHydrationBoundaryProps) {
  const client = useQueryClient();

  // During render, as `HydrationBoundary` does, because the children read the data right after.
  // Not in `useMemo`: React Compiler removes one whose result is not used. A repeat changes nothing.
  hydratePendingQueries(client, state);

  return <HydrationBoundary state={state}>{children}</HydrationBoundary>;
}
