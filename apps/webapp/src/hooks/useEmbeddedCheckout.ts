"use client";

import { detachPromise } from "@bondery/helpers/async";
import { API_ROUTES, IDEMPOTENCY_KEY_HEADER } from "@bondery/helpers/globals/paths";
import { generateId } from "@bondery/helpers/ids/generate-id";
import {
  errorNotificationTemplate,
  successNotificationTemplate,
  warningNotificationTemplate,
} from "@bondery/mantine-next";
import type { SubscriptionStatus } from "@bondery/schemas";
import { checkoutResponseSchema } from "@bondery/schemas";
import { notifications } from "@mantine/notifications";
import type { StripeEmbeddedCheckout } from "@stripe/stripe-js";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, clientApiJson } from "@/lib/api/client";
import { getSubscriptionStatus } from "@/lib/api/domains/subscription";
import { isUnauthorizedApiError } from "@/lib/auth/handleUnauthorizedSession";
import { useCheckoutTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { invalidateSubscription } from "@/lib/query/invalidation";

const CHECKOUT_POLL_INTERVAL_MS = 800;
const WEBHOOK_CONFIRM_TIMEOUT_MS = 10_000;
const MOUNT_WAIT_FRAMES = 60;

interface UseEmbeddedCheckoutOptions {
  checkoutMountId: string;
  onSuccess?: () => void;
}

interface UseEmbeddedCheckoutResult {
  closeCheckout: () => void;
  isLoading: boolean;
  isModalOpen: boolean;
  openCheckout: () => Promise<void>;
}

function isCheckoutConfirmed(status: SubscriptionStatus | null): boolean {
  return status?.plan === "premium";
}

function teardownCheckout(checkout: StripeEmbeddedCheckout | null): void {
  if (!checkout) {
    return;
  }
  try {
    checkout.unmount();
  } catch {
    // Not mounted yet, or already unmounted.
  }
  try {
    checkout.destroy();
  } catch {
    // Already destroyed.
  }
}

async function waitForMountNode(id: string): Promise<HTMLElement | null> {
  for (let frame = 0; frame < MOUNT_WAIT_FRAMES; frame += 1) {
    const node = document.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (node) {
      return node;
    }
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
  return document.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
}

export function useEmbeddedCheckout({
  checkoutMountId,
  onSuccess,
}: UseEmbeddedCheckoutOptions): UseEmbeddedCheckoutResult {
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const checkoutRef = useRef<StripeEmbeddedCheckout | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const openGenerationRef = useRef(0);
  /** One Checkout open. A second click reuses this key until close, success, or a terminal error. */
  const idempotencyKeyRef = useRef<string | null>(null);
  const clearIdempotencyKey = () => {
    idempotencyKeyRef.current = null;
  };
  const storeCheckout = (checkout: StripeEmbeddedCheckout) => {
    checkoutRef.current = checkout;
  };
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useCheckoutTranslations();
  const { stripePublishableKey } = useWebappRuntimeConfig();

  const handleCheckoutConfirmed = () => {
    detachPromise(invalidateSubscription(queryClient));
    onSuccess?.();
    router.refresh();
  };

  const stopPolling = () => {
    if (pollTimerRef.current !== null && pollTimerRef.current !== undefined) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const closeCheckout = () => {
    openGenerationRef.current += 1;
    idempotencyKeyRef.current = null;
    stopPolling();
    teardownCheckout(checkoutRef.current);
    checkoutRef.current = null;
    setIsModalOpen(false);
    setIsLoading(false);
  };

  useEffect(
    () => () => {
      closeCheckout();
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: React Compiler memoizes this function, which Biome cannot see.
    [closeCheckout],
  );

  const showCheckoutError = () => {
    notifications.show(
      errorNotificationTemplate({
        description: t("errorMessage"),
        title: t("errorTitle"),
      }),
    );
  };

  const openCheckout = async () => {
    if (!stripePublishableKey) {
      showCheckoutError();
      return;
    }

    const generation = openGenerationRef.current + 1;
    openGenerationRef.current = generation;
    stopPolling();
    teardownCheckout(checkoutRef.current);
    checkoutRef.current = null;
    setIsLoading(true);

    let idempotencyKey = idempotencyKeyRef.current;
    if (idempotencyKey === null) {
      idempotencyKey = generateId();
      idempotencyKeyRef.current = idempotencyKey;
    }

    let clientSecret: string;
    try {
      const checkoutSession = await clientApiJson(
        API_ROUTES.SUBSCRIPTIONS_CHECKOUT,
        checkoutResponseSchema,
        {
          headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
          method: "POST",
        },
      );
      ({ clientSecret } = checkoutSession);
    } catch (error) {
      if (generation !== openGenerationRef.current) {
        return;
      }
      clearIdempotencyKey();
      if (error instanceof ApiError && error.status === 409 && error.code === "conflict") {
        notifications.show(
          warningNotificationTemplate({
            description: t("alreadySubscribedMessage"),
            title: t("alreadySubscribedTitle"),
          }),
        );
        setIsLoading(false);
        return;
      }

      if (isUnauthorizedApiError(error)) {
        setIsLoading(false);
        return;
      }

      showCheckoutError();
      setIsLoading(false);
      return;
    }

    if (generation !== openGenerationRef.current) {
      return;
    }

    const { loadStripe } = await import("@stripe/stripe-js");
    const stripe = await loadStripe(stripePublishableKey);

    if (generation !== openGenerationRef.current) {
      return;
    }

    if (!stripe) {
      clearIdempotencyKey();
      showCheckoutError();
      setIsLoading(false);
      return;
    }

    setIsModalOpen(true);
    const mountNode = await waitForMountNode(checkoutMountId);
    if (generation !== openGenerationRef.current) {
      return;
    }

    if (!mountNode) {
      clearIdempotencyKey();
      showCheckoutError();
      setIsLoading(false);
      setIsModalOpen(false);
      return;
    }

    try {
      const checkout = await stripe.createEmbeddedCheckoutPage({
        fetchClientSecret: async () => clientSecret,
      });
      if (generation !== openGenerationRef.current) {
        teardownCheckout(checkout);
        return;
      }

      storeCheckout(checkout);
      checkout.mount(mountNode);
      setIsLoading(false);

      const started = Date.now();
      pollTimerRef.current = window.setInterval(() => {
        detachPromise(
          (async () => {
            if (generation !== openGenerationRef.current) {
              return;
            }

            if (Date.now() - started > WEBHOOK_CONFIRM_TIMEOUT_MS) {
              return;
            }

            try {
              const status = await getSubscriptionStatus();
              if (generation !== openGenerationRef.current || !isCheckoutConfirmed(status)) {
                return;
              }

              closeCheckout();
              notifications.show(
                successNotificationTemplate({
                  description: t("successMessage"),
                  reason: "invisible",
                  title: t("successTitle"),
                }),
              );
              handleCheckoutConfirmed();
            } catch {
              // Keep polling while checkout is open.
            }
          })(),
        );
      }, CHECKOUT_POLL_INTERVAL_MS);
    } catch {
      if (generation !== openGenerationRef.current) {
        return;
      }
      closeCheckout();
      showCheckoutError();
    }
  };

  return { closeCheckout, isLoading, isModalOpen, openCheckout };
}
