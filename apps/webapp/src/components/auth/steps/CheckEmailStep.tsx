import { ButtonStack, StackButton } from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { IconMailForward } from "@tabler/icons-react";
import type { ReactNode, Ref } from "react";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { LoginHeading } from "../LoginHeading";

type CheckEmailStepProps = {
  /** The other way out of this step, below the resend button. */
  children: ReactNode;
  description: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  isBusy: boolean;
  isSending: boolean;
  notice?: ReactNode;
  onResend: () => void;
  resendSeconds: number;
};

export function CheckEmailStep({
  children,
  description,
  headingRef,
  isBusy,
  isSending,
  notice,
  onResend,
  resendSeconds,
}: CheckEmailStepProps) {
  const t = useLoginPageTranslations();
  const isWaiting = resendSeconds > 0;

  return (
    <Stack gap="lg">
      <LoginHeading ref={headingRef} title={t("CheckYourEmail")}>
        {description}
      </LoginHeading>
      {notice}
      <ButtonStack align="center">
        <StackButton
          data-testid="login-email-resend"
          disabled={isWaiting || (isBusy && !isSending)}
          icon={isWaiting ? undefined : <IconMailForward size={20} />}
          isLoading={isSending}
          loadingLabel={t("LoadingSendLoginLink")}
          onClick={onResend}
          variant="default"
        >
          {isWaiting ? t("ResendInSeconds", { seconds: resendSeconds }) : t("ResendSignInLink")}
        </StackButton>
        {children}
      </ButtonStack>
    </Stack>
  );
}
