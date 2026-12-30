import { ButtonStack, StackButton } from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { IconMailForward } from "@tabler/icons-react";
import type { Ref } from "react";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { LoginHeading } from "../LoginHeading";

type LinkExpiredStepProps = {
  headingRef: Ref<HTMLHeadingElement>;
  onLogInAnotherWay: () => void;
  onRequestNewLink: () => void;
};

export function LinkExpiredStep({
  headingRef,
  onLogInAnotherWay,
  onRequestNewLink,
}: LinkExpiredStepProps) {
  const t = useLoginPageTranslations();

  return (
    <Stack gap="lg">
      <LoginHeading ref={headingRef} title={t("InvalidLinkTitle")}>
        {t("InvalidLinkText")}
      </LoginHeading>
      <ButtonStack align="center">
        <StackButton
          color="branding-primary"
          data-testid="login-email-request-new"
          icon={<IconMailForward size={20} />}
          onClick={onRequestNewLink}
        >
          {t("RequestNewLink")}
        </StackButton>
        <StackButton onClick={onLogInAnotherWay} variant="subtle">
          {t("LogInAnotherWay")}
        </StackButton>
      </ButtonStack>
    </Stack>
  );
}
