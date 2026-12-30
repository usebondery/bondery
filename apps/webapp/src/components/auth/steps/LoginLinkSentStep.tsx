import { StackButton } from "@bondery/mantine-next";
import { Alert } from "@mantine/core";
import { IconDeviceMobile } from "@tabler/icons-react";
import type { Ref } from "react";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { BOLD_EMAIL_TAG } from "../boldEmailTag";
import { CheckEmailStep } from "./CheckEmailStep";

type LoginLinkSentStepProps = {
  connectAppName?: string | null;
  email: string;
  headingRef: Ref<HTMLHeadingElement>;
  isBusy: boolean;
  isSending: boolean;
  /** An authorization-server sign-in only works where it started. */
  isSameDeviceOnly: boolean;
  onResend: () => void;
  onUseAnotherEmail: () => void;
  resendSeconds: number;
};

export function LoginLinkSentStep({
  connectAppName,
  email,
  headingRef,
  isBusy,
  isSameDeviceOnly,
  isSending,
  onResend,
  onUseAnotherEmail,
  resendSeconds,
}: LoginLinkSentStepProps) {
  const t = useLoginPageTranslations();
  const resolveNotice = () => {
    if (connectAppName) {
      return t("OpenLinkOnThisDevice", { app: connectAppName });
    }
    return isSameDeviceOnly ? t("OpenLinkOnThisDeviceOauth") : null;
  };
  const notice = resolveNotice();

  return (
    <CheckEmailStep
      description={
        <TypedTrans
          components={BOLD_EMAIL_TAG}
          i18nKey="CheckYourEmailText"
          t={t}
          values={{ email }}
        />
      }
      headingRef={headingRef}
      isBusy={isBusy}
      isSending={isSending}
      notice={
        notice ? (
          <Alert color="yellow" icon={<IconDeviceMobile size={20} />}>
            {notice}
          </Alert>
        ) : null
      }
      onResend={onResend}
      resendSeconds={resendSeconds}
    >
      <StackButton disabled={isBusy} onClick={onUseAnotherEmail} variant="subtle">
        {t("UseAnotherEmail")}
      </StackButton>
    </CheckEmailStep>
  );
}
