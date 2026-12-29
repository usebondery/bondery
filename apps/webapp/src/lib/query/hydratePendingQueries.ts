import { type DehydratedState, hydrate, type QueryClient } from "@tanstack/react-query";

/**
 * Gives the server data to each query that the browser started but has no data for yet.
 *
 * `HydrationBoundary` adds new queries during render and leaves existing ones to an effect. On a
 * slow load the shell asks for the settings before the streamed page arrives, so the query exists
 * and is empty. The page then renders its loading state where the server rendered content.
 * A query that already has data stays as it is.
 */
export function hydratePendingQueries(client: QueryClient, state: DehydratedState): void {
  const cache = client.getQueryCache();
  const queries = state.queries.filter((query) => {
    const existing = cache.get(query.queryHash);
    return existing !== undefined && existing.state.data === undefined;
  });
  if (queries.length > 0) {
    hydrate(client, { queries });
  }
}
