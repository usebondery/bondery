"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, loadingNotificationTemplate } from "@bondery/mantine-next";
import { Button, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconLogout } from "@tabler/icons-react";
import { endSession } from "@/lib/auth/endSession";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { SettingsActionRow } from "./SettingsActionRow";

export function LogoutSection() {
  const tCommon = useCommonTranslations();

  const t = useSettingsPageTranslations("DataManagement");

  const handleLogout = async () => {
    const loadingNotification = notifications.show({
      ...loadingNotificationTemplate({
        description: t("SignOutWait"),
        title: t("SigningOut"),
      }),
    });

    try {
      await endSession({ reason: "user_initiated" });
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("UpdateError"),
        }),
      );
    } finally {
      notifications.hide(loadingNotification);
    }
  };

  return (
    <SettingsActionRow
      action={
        <Button
          color="blue"
          leftSection={<IconLogout size={16} />}
          onClick={handleLogout}
          variant="light"
        >
          {t("SignOutButton")}
        </Button>
      }
    >
      <Text fw={500} mb={4} size="sm">
        {t("SignOut")}
      </Text>
      <Text c="dimmed" size="xs">
        {t("SignOutDescription")}
      </Text>
    </SettingsActionRow>
  );
}
