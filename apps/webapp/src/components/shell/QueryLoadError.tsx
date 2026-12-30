"use client";

import { Button } from "@mantine/core";
import { IconRefresh } from "@tabler/icons-react";
import { useState } from "react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { MessagePage } from "./missing/MessagePage";

interface QueryLoadErrorProps {
  onRetry: () => void;
}

export function QueryLoadError({ onRetry }: QueryLoadErrorProps) {
  const t = useCommonTranslations();
  const [retryCount, setRetryCount] = useState(0);

  return (
    <MessagePage
      action={
        <Button
          leftSection={<IconRefresh size={20} />}
          onClick={() => {
            // The drawing plays again, so a retry that fails still shows that something happened.
            setRetryCount((count) => count + 1);
            onRetry();
          }}
          radius="xl"
          size="md"
        >
          {t("actions.retry")}
        </Button>
      }
      art="failed"
      artKey={retryCount}
      text={t("errors.apiUnreachable")}
      title={t("errors.requestFailed")}
    />
  );
}
