import type { ReactNode, Ref } from "react";
import type { ReconfirmPurpose } from "@/lib/auth/reconfirm";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { BOLD_EMAIL_TAG } from "../boldEmailTag";
import { LoginMethodsStep } from "./LoginMethodsStep";

type ConfirmMethodsStepProps = {
  accountEmail: string;
  children: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  purpose: ReconfirmPurpose;
};

/** Says what the user is about to do, and with which account. */
export function ConfirmMethodsStep({
  accountEmail,
  children,
  headingRef,
  purpose,
}: ConfirmMethodsStepProps) {
  const t = useLoginPageTranslations();

  return (
    <LoginMethodsStep
      description={
        <>
          {t(`ConfirmActions.${purpose}`)}{" "}
          <TypedTrans
            components={BOLD_EMAIL_TAG}
            i18nKey="ConfirmLogInAgain"
            t={t}
            values={{ email: accountEmail }}
          />
        </>
      }
      headingRef={headingRef}
      title={t("ConfirmTitle")}
    >
      {children}
    </LoginMethodsStep>
  );
}
