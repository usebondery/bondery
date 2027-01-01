import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { SubscriptionStatus } from "@bondery/schemas";
import { subscriptionStatusResponseSchema } from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import { parseSubscriptionStatus, SUBSCRIPTION_API_PATH } from "@/lib/api/resources/subscription";

export async function getSubscriptionStatus(): Promise<SubscriptionStatus | null> {
  const raw = await clientApiJson(SUBSCRIPTION_API_PATH, subscriptionStatusResponseSchema);

  return parseSubscriptionStatus(raw);
}

export async function syncSubscription(): Promise<void> {
  await clientApiSend(API_ROUTES.SUBSCRIPTIONS_SYNC, { method: "POST" });
}
