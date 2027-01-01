"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { ButtonStack, StackButton } from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { LoginBrandShell } from "@/components/auth/LoginBrandShell";
import { LoginHeading } from "@/components/auth/LoginHeading";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";

export function GoodbyeClient() {
  const t = useLoginPageTranslations("Goodbye");
  const { websiteUrl } = useWebappRuntimeConfig();

  return (
    <LoginBrandShell art="name-tag" websiteUrl={websiteUrl}>
      <Stack gap="lg">
        <LoginHeading title={t("Title")}>{t("Description")}</LoginHeading>
        <ButtonStack align="center">
          <StackButton
            color="branding-primary"
            component="a"
            data-testid="goodbye-login"
            href={WEBAPP_ROUTES.LOGIN}
            icon={<IconArrowLeft size={20} />}
          >
            {t("BackToLogin")}
          </StackButton>
        </ButtonStack>
      </Stack>
    </LoginBrandShell>
  );
}
