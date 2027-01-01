import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { CreateInteractionInput, UpdateInteractionInput } from "@bondery/schemas";
import { interactionResponseSchema, interactionsListResponseSchema } from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import {
  buildInteractionDetailPath,
  buildInteractionsListPath,
  type InteractionDetail,
  type InteractionsListParams,
  type InteractionsListResult,
  parseInteractionsList,
} from "@/lib/api/resources/interactions";

export type {
  InteractionsListParams,
  InteractionsListResult,
} from "@/lib/api/resources/interactions";

export async function getInteractionsList(
  params: InteractionsListParams = {},
): Promise<InteractionsListResult> {
  const raw = await clientApiJson(
    buildInteractionsListPath(params),
    interactionsListResponseSchema,
  );
  return parseInteractionsList(raw, params.limit ?? 50);
}

export async function getInteractionDetail(id: string): Promise<InteractionDetail> {
  const { interaction } = await clientApiJson(
    buildInteractionDetailPath(id),
    interactionResponseSchema,
  );
  return interaction;
}

export async function createInteraction(body: CreateInteractionInput): Promise<InteractionDetail> {
  const { interaction } = await clientApiJson(API_ROUTES.INTERACTIONS, interactionResponseSchema, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  return interaction;
}

export async function updateInteraction(
  id: string,
  body: UpdateInteractionInput,
): Promise<InteractionDetail> {
  const { interaction } = await clientApiJson(
    `${API_ROUTES.INTERACTIONS}/${id}`,
    interactionResponseSchema,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "PATCH",
    },
  );
  return interaction;
}

export async function deleteInteraction(id: string) {
  await clientApiSend(`${API_ROUTES.INTERACTIONS}/${id}`, { method: "DELETE" });
}
