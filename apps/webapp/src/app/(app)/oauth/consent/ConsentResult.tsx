"use client";

import { Box } from "@mantine/core";
import { LoginHeading } from "@/components/auth/LoginHeading";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";

type ConsentResultProps = {
  app: string;
  isConnected: boolean;
  /** The browser goes back to the app by itself. */
  isLeaving: boolean;
};

/** The button that had focus is gone, so focus goes to the result. Screen readers then say it. */
function focusOnMount(node: HTMLHeadingElement | null) {
  node?.focus();
}

/** What the page says after the answer. It stays when the app is outside the browser. */
export function ConsentResult({ app, isConnected, isLeaving }: ConsentResultProps) {
  const t = useOAuthConsentTranslations();

  return (
    <Box data-testid="oauth-consent-result" style={{ overflowWrap: "anywhere" }}>
      <LoginHeading
        ref={focusOnMount}
        title={isConnected ? t("ConnectedTitle", { app }) : t("DeniedTitle", { app })}
      >
        {isLeaving ? t("ReturningText", { app }) : t("ReturnText", { app })}
      </LoginHeading>
    </Box>
  );
}
