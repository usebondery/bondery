"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { Group, Switch, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { applyPostHogConsentState } from "@/lib/analytics/client";
import { saveAnalyticsConsent, savedAnalyticsConsent } from "@/lib/analytics/consent";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useSettingsQuery, useUpdateSettingsMutation } from "@/lib/query/hooks/useSettings";

export function ProductAnalyticsSection() {
  const t = useSettingsPageTranslations("DataManagement.ProductAnalytics");
  const tCommon = useCommonTranslations();
  const { data: settingsResult } = useSettingsQuery();
  const updateSettings = useUpdateSettingsMutation();
  const enabled = savedAnalyticsConsent(settingsResult?.data);
  if (enabled === null) {
    return null;
  }

  const handleToggle = async (checked: boolean) => {
    try {
      await saveAnalyticsConsent({
        applyConsent: applyPostHogConsentState,
        isEnabled: checked,
        save: (isEnabled) => updateSettings.mutateAsync({ productAnalyticsEnabled: isEnabled }),
      });
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdate"),
        }),
      );
    }
  };

  return (
    <Group align="flex-start" justify="space-between" wrap="nowrap">
      <div style={{ flex: 1 }}>
        <Text fw={500} mb={4} size="sm">
          {t("Title")}
        </Text>
        <Text c="dimmed" size="xs">
          {t("Description")}
        </Text>
      </div>
      <Switch
        aria-label={t("SwitchLabel")}
        checked={enabled}
        disabled={updateSettings.isPending}
        onChange={(event) => detachPromise(handleToggle(event.currentTarget.checked))}
        styles={{
          body: { alignItems: "center" },
          labelWrapper: { display: "none" },
          root: { alignItems: "center", display: "flex", height: 36 },
        }}
      />
    </Group>
  );
}
