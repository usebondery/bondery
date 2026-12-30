import { Stack } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import type { ReconfirmPurpose } from "@/lib/auth/reconfirm";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { LoginMethodsStep } from "./LoginMethodsStep";

type ConfirmMethodsStepProps = {
  /** The account to log in with again. */
  accountCard: ReactNode;
  children: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  purpose: ReconfirmPurpose;
};

/** Says what the user is about to do, and with which account. */
export function ConfirmMethodsStep({
  accountCard,
  children,
  headingRef,
  purpose,
}: ConfirmMethodsStepProps) {
  const t = useLoginPageTranslations();

  return (
    <LoginMethodsStep
      description={t(`ConfirmActions.${purpose}`)}
      headingRef={headingRef}
      title={t("ConfirmTitle")}
    >
      <Stack gap="md">
        {accountCard}
        {children}
      </Stack>
    </LoginMethodsStep>
  );
}
