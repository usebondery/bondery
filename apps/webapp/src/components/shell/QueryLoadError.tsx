"use client";

import { IconRefresh } from "@tabler/icons-react";
import { useState } from "react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { MessagePage } from "./message/MessagePage";

interface QueryLoadErrorProps {
  onRetry: () => void;
}

export function QueryLoadError({ onRetry }: QueryLoadErrorProps) {
  const t = useCommonTranslations();
  const [retryCount, setRetryCount] = useState(0);

  return (
    <MessagePage
      action={{
        icon: IconRefresh,
        label: t("actions.retry"),
        onClick: () => {
          // The drawing plays again, so a retry that fails still shows that something happened.
          setRetryCount((count) => count + 1);
          onRetry();
        },
      }}
      art="failed"
      artKey={retryCount}
      headingOrder={1}
      text={t("errors.apiUnreachable")}
      title={t("errors.requestFailed")}
    />
  );
}
