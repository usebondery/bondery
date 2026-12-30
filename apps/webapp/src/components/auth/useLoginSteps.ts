import { useState } from "react";
import { isMagicLinkVerifyErrorCode } from "@/lib/auth/last-login-method";
import { stripTransientAuthErrorFromLocation } from "@/lib/auth/magic-link-urls";
import { useResendCountdown } from "./useResendCountdown";
import { useStepFocus } from "./useStepFocus";

type LoginStep = "email" | "expired" | "methods" | "sent";

type LoginStepsOptions = {
  onEmailSubmit: (email: string) => Promise<boolean>;
  queryError: string | null;
};

/** Which step the login card shows, and the login link that was sent. */
export function useLoginSteps({ onEmailSubmit, queryError }: LoginStepsOptions) {
  // State, not the URL: the error leaves the address bar and the step must stay.
  const [step, setStep] = useState<LoginStep>(() =>
    isMagicLinkVerifyErrorCode(queryError) ? "expired" : "methods",
  );
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const resend = useResendCountdown();
  const { headingRef, requestFocus } = useStepFocus();

  const goToStep = (next: LoginStep) => {
    // The email step focuses its field instead.
    if (next !== "email") {
      requestFocus();
    }
    setStep(next);
  };

  const sendLink = async (email: string) => {
    const sent = await onEmailSubmit(email);
    if (!sent) {
      return false;
    }

    stripTransientAuthErrorFromLocation();
    setSentEmail(email);
    resend.start();
    return true;
  };

  const submitEmail = async (email: string) => {
    // A link to this address is still fresh, so do not send a second one.
    const isAlreadySent = email === sentEmail && resend.seconds > 0;
    if (isAlreadySent || (await sendLink(email))) {
      goToStep("sent");
    }
  };

  return {
    goToStep,
    headingRef,
    resendSeconds: resend.seconds,
    sendLink,
    sentEmail,
    step,
    submitEmail,
  };
}
