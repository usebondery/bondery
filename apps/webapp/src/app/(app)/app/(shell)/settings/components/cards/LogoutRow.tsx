"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, loadingNotificationTemplate } from "@bondery/mantine-next";
import { Button } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconLogout } from "@tabler/icons-react";
import { endSession } from "@/lib/auth/endSession";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { SettingsRow } from "../layout/SettingsRow";

export function LogoutRow() {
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
    <SettingsRow description={t("SignOutDescription")} kind="action" title={t("SignOut")}>
      <Button
        color="blue"
        leftSection={<IconLogout size={16} />}
        onClick={handleLogout}
        variant="light"
      >
        {t("SignOutButton")}
      </Button>
    </SettingsRow>
  );
}
