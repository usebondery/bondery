"use client";

import { detachPromise } from "@bondery/helpers/async";
import { Button } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDeleteAccountMutation } from "@/lib/query/hooks/useSettings";
import { openDeleteAccountConfirm } from "../../settingsAuthActions";
import { SettingsRow } from "../layout/SettingsRow";

export function DeleteAccountRow() {
  const tCommon = useCommonTranslations();
  const t = useSettingsPageTranslations("DataManagement");
  const deleteAccountMutation = useDeleteAccountMutation();

  const handleDeleteAccount = async () => {
    const stepped = await ensureFreshIdentity({ purpose: "delete_account" });
    if (stepped !== "fresh") {
      return;
    }

    openDeleteAccountConfirm({
      deleteAccount: (token) => deleteAccountMutation.mutateAsync(token),
      t,
      tCommon,
    });
  };

  return (
    <SettingsRow
      description={t("DeleteAccountDescription")}
      isDangerous
      kind="action"
      title={t("DeleteAccount")}
    >
      <Button
        color="red"
        leftSection={<IconTrash size={16} />}
        onClick={() => detachPromise(handleDeleteAccount())}
        variant="light"
      >
        {t("DeleteButton")}
      </Button>
    </SettingsRow>
  );
}
