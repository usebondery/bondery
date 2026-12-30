"use client";

import { ButtonStack, StackButton } from "@bondery/mantine-next";
import { IconCheck, IconX } from "@tabler/icons-react";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";

type ConsentDecisionValue = "approve" | "deny";

type ConsentDecisionProps = {
  onDecide: (decision: ConsentDecisionValue) => void;
  submitting: ConsentDecisionValue | null;
};

function ConsentDecision({ onDecide, submitting }: ConsentDecisionProps) {
  const t = useOAuthConsentTranslations();

  return (
    <ButtonStack align="center" isPhoneFooter mt="auto">
      <StackButton
        color="branding-primary"
        data-testid="oauth-consent-approve"
        disabled={submitting === "deny"}
        icon={<IconCheck size={20} />}
        isLoading={submitting === "approve"}
        onClick={() => onDecide("approve")}
      >
        {t("Approve")}
      </StackButton>
      <StackButton
        data-testid="oauth-consent-deny"
        disabled={submitting === "approve"}
        icon={<IconX size={20} />}
        isLoading={submitting === "deny"}
        onClick={() => onDecide("deny")}
        variant="default"
      >
        {t("Deny")}
      </StackButton>
    </ButtonStack>
  );
}

export { ConsentDecision, type ConsentDecisionValue };
