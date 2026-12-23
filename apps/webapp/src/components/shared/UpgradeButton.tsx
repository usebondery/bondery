"use client";

import { detachPromise } from "@bondery/helpers/async";
import type { ButtonProps } from "@mantine/core";
import { Button, Modal } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useId } from "react";
import { useEmbeddedCheckout } from "@/hooks/useEmbeddedCheckout";
import { useFeature } from "@/hooks/useFeature";
import { useCheckoutTranslations } from "@/lib/i18n/generated/hooks";
import { useSubscriptionQuery } from "@/lib/query/hooks/useSubscription";

type UpgradeButtonProps = Omit<ButtonProps, "onClick" | "loading"> & {
  onSuccess?: () => void;
};

export function UpgradeButton({ onSuccess, ...rest }: UpgradeButtonProps) {
  const t = useCheckoutTranslations();
  const checkoutMountId = `stripe-embedded-checkout-${useId().replace(/:/gu, "")}`;
  const billing = useFeature("billing");
  const { data: subscriptionStatus } = useSubscriptionQuery();
  const { closeCheckout, openCheckout, isLoading, isModalOpen } = useEmbeddedCheckout({
    checkoutMountId,
    onSuccess,
  });

  /**
   * A deployment that sells nothing shows no upgrade control at all: no button, no tooltip, and
   * nothing disabled. A control a user cannot use is the dead end ADR 0038 section 7 forbids.
   *
   * `SubscriptionStatus.upgradesEnabled` carries the same answer over the wire, for clients that
   * have not adopted the snapshot yet, and an explicit `false` from it is honoured too. The
   * snapshot is the gate a new control should use; the field is retired in a later release.
   */
  if (!billing.isAvailable || subscriptionStatus?.upgradesEnabled === false) {
    return null;
  }

  return (
    <>
      <Button
        leftSection={<IconSparkles size={16} />}
        loading={isLoading}
        onClick={() => detachPromise(openCheckout())}
        {...rest}
      >
        {t("upgradeToPremium")}
      </Button>
      <Modal
        centered
        keepMounted
        onClose={closeCheckout}
        opened={isModalOpen}
        size="lg"
        title="Checkout"
      >
        <div id={checkoutMountId} />
      </Modal>
    </>
  );
}
