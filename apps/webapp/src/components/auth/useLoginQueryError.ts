import { getAuthUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";
import { useEffect, useRef } from "react";
import { isOAuthAuthorizationServerError } from "@/lib/auth/authorization-server-error";
import { isMagicLinkVerifyErrorCode } from "@/lib/auth/last-login-method";
import { stripTransientAuthErrorFromLocation } from "@/lib/auth/magic-link-urls";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";

/** Reports `?error=` once and removes it, so a reload does not show the error again. */
export function useLoginQueryError(queryError: string | null) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const shownQueryErrorRef = useRef<string | null>(null);

  useEffect(() => {
    if (!queryError || shownQueryErrorRef.current === queryError) {
      return;
    }

    shownQueryErrorRef.current = queryError;
    // The page stays on this error, so it stays in the address bar.
    if (isOAuthAuthorizationServerError(queryError)) {
      return;
    }

    // A dead login link has its own step, so it needs no toast.
    if (!isMagicLinkVerifyErrorCode(queryError)) {
      notifications.show(
        errorNotificationTemplate({
          description: getAuthUserFacingError({ code: queryError }, tCommon),
          id: `login-query-error-${queryError}`,
          title: t("AuthenticationError"),
        }),
      );
    }
    stripTransientAuthErrorFromLocation();
  }, [queryError, t, tCommon]);
}
