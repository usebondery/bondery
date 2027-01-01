import "server-only";

import type { SubscriptionStatus } from "@bondery/schemas";
import { subscriptionStatusResponseSchema } from "@bondery/schemas";
import { parseSubscriptionStatus, SUBSCRIPTION_API_PATH } from "@/lib/api/resources/subscription";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const DEFAULT_OPTIONS: ServerApiFetchOptions = {
  cache: "no-store",
};

export async function getSubscriptionStatusServer(
  options: ReadOptions = {},
): Promise<SubscriptionStatus | null> {
  const raw = await serverApiJson(
    SUBSCRIPTION_API_PATH,
    subscriptionStatusResponseSchema,
    undefined,
    {
      ...DEFAULT_OPTIONS,
      ...options,
    },
  );
  return parseSubscriptionStatus(raw);
}
