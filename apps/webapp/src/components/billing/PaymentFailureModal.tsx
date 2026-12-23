"use client";

import { API_ROUTES, toBffApiPath } from "@bondery/helpers/globals/paths";
import { ModalFooter, ModalScrollLayout, ModalTitle } from "@bondery/mantine-next";
import { Modal, Text } from "@mantine/core";
import { IconAlertTriangle, IconExternalLink } from "@tabler/icons-react";
import { useFeature } from "@/hooks/useFeature";
import { useCheckoutTranslations } from "@/lib/i18n/generated/hooks";
import { useSubscriptionQuery } from "@/lib/query/hooks/useSubscription";

export function PaymentFailureModal() {
  const t = useCheckoutTranslations();
  const billing = useFeature("billing");
  const { data: subscriptionStatus } = useSubscriptionQuery();

  const portalUrl = toBffApiPath(API_ROUTES.SUBSCRIPTIONS_PORTAL);
  /**
   * This modal cannot be dismissed and its only action is the Stripe portal, which answers 404
   * on a deployment where billing is not available. Showing it there would lock a user out of
   * their own data over a plan they cannot manage, so it does not open.
   */
  const paymentBlocked = billing.isAvailable && (subscriptionStatus?.paymentBlocked ?? false);

  return (
    <Modal
      centered
      closeOnClickOutside={false}
      closeOnEscape={false}
      onClose={() => {
        // no-op: payment block cannot be dismissed without the portal
      }}
      opened={paymentBlocked}
      title={
        <ModalTitle
          icon={<IconAlertTriangle size={24} />}
          isDangerous
          text={t("paymentBlockedTitle")}
        />
      }
      withCloseButton={false}
    >
      <ModalScrollLayout
        fitContent
        footer={
          <ModalFooter
            actionHref={portalUrl}
            actionLabel={t("paymentBlockedAction")}
            actionLeftSection={<IconExternalLink size={16} />}
            mt={0}
          />
        }
      >
        <Text size="sm">{t("paymentBlockedMessage")}</Text>
      </ModalScrollLayout>
    </Modal>
  );
}
