import "server-only";

import { interactionResponseSchema, interactionsListResponseSchema } from "@bondery/schemas";
import {
  buildInteractionDetailPath,
  buildInteractionsListPath,
  type InteractionDetail,
  type InteractionsListParams,
  type InteractionsListResult,
  parseInteractionsList,
} from "@/lib/api/resources/interactions";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const INTERACTIONS_TAG = { next: { tags: ["interactions"] } } satisfies ServerApiFetchOptions;

export async function getInteractionsListServer(
  params: InteractionsListParams = {},
  options: ReadOptions = {},
): Promise<InteractionsListResult> {
  const raw = await serverApiJson(
    buildInteractionsListPath(params),
    interactionsListResponseSchema,
    undefined,
    { ...INTERACTIONS_TAG, ...options },
  );
  return parseInteractionsList(raw, params.limit ?? 50);
}

export async function getInteractionDetailServer(
  id: string,
  options: ReadOptions = {},
): Promise<InteractionDetail> {
  const { interaction } = await serverApiJson(
    buildInteractionDetailPath(id),
    interactionResponseSchema,
    undefined,
    { ...INTERACTIONS_TAG, ...options },
  );
  return interaction;
}
