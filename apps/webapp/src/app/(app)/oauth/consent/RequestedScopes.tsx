"use client";

import { List, ThemeIcon } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";

/** Each scope that the client requests, for clients that have no access levels. */
export function RequestedScopes({ scopes }: { scopes: string[] }) {
  const t = useOAuthConsentTranslations();

  return (
    <List
      aria-label={t("RequestedPermissions")}
      center
      icon={
        <ThemeIcon color="branding-primary" radius="xl" size={20} variant="light">
          <IconCheck size={12} />
        </ThemeIcon>
      }
      size="sm"
      spacing="xs"
    >
      {scopes.map((scope) => (
        // Scopes such as `api:access` hold a colon, which i18next reads as a namespace by default.
        <List.Item key={scope}>
          {t(`Scopes.${scope}`, { defaultValue: scope, nsSeparator: false })}
        </List.Item>
      ))}
    </List>
  );
}
