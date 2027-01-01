"use client";

import {
  getAuthUserFacingError,
  getUserFacingError,
  sessionEndReasonFromError,
} from "@bondery/helpers/api";
import {
  errorNotificationTemplate,
  loadingNotificationTemplate,
  ModalTitle,
} from "@bondery/mantine-next";
import type { TranslateFn } from "@bondery/translations";
import { Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle, IconTrash, IconUnlink } from "@tabler/icons-react";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { mintStepUpNonce } from "@/lib/api/domains/step-up";
import { betterAuthUnlinkAccountId } from "@/lib/auth/better-auth-unlink-account-id";
import { createWebappAuthClient } from "@/lib/auth/client";
import { endSession } from "@/lib/auth/endSession";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { INTEGRATION_PROVIDERS } from "@/lib/platform/config";

type UserIdentity = {
  id: string;
  identity_id: string;
  provider: string;
  user_id: string;
};

function identityMatchesProvider(identity: UserIdentity, provider: "github" | "linkedin"): boolean {
  if (identity.provider === provider || identity.provider === providerKeyFor(provider)) {
    return true;
  }
  return provider === "linkedin" && identity.provider === "linkedin_oidc";
}

async function confirmUnlinkProvider(options: {
  identities: UserIdentity[];
  onUnlinked: (provider: "github" | "linkedin") => void;
  provider: "github" | "linkedin";
  t: TranslateFn<"SettingsPage", "Profile">;
  tCommon: TranslateFn<"common">;
}): Promise<void> {
  const { provider, t, tCommon } = options;
  try {
    const targetIdentity = options.identities.find((identity) =>
      identityMatchesProvider(identity, provider),
    );

    if (!targetIdentity) {
      throw new Error(`${provider} identity not found`);
    }

    const authClient = createWebappAuthClient();
    const { error } = await authClient.unlinkAccount({
      accountId: betterAuthUnlinkAccountId(targetIdentity),
    });
    if (error) {
      throw error;
    }

    options.onUnlinked(provider);
  } catch (error) {
    notifications.show(
      errorNotificationTemplate({
        description: getAuthUserFacingError(error, tCommon),
        title: t("CouldNotUnlinkAccount"),
      }),
    );
  }
}

export function providerKeyFor(provider: "github" | "linkedin"): string {
  return INTEGRATION_PROVIDERS.find((item) => item.provider === provider)?.providerKey ?? provider;
}

export async function runLinkSocialProvider(provider: "github" | "linkedin"): Promise<void> {
  const authClient = createWebappAuthClient();
  const { data, error } = await authClient.linkSocial({ provider });
  if (error) {
    throw error;
  }
  if (data?.url) {
    window.location.href = data.url;
  }
}

export function openUnlinkProviderConfirm(options: {
  displayName: string;
  identities: UserIdentity[];
  onUnlinked: (provider: "github" | "linkedin") => void;
  provider: "github" | "linkedin";
  t: TranslateFn<"SettingsPage", "Profile">;
  tCommon: TranslateFn<"common">;
}): void {
  const { t } = options;

  openStandardConfirmModal({
    cancelLabel: t("Cancel"),
    confirmColor: "red",
    confirmLabel: t("UnlinkAccountButton"),
    message: (
      <Text size="sm">
        <TypedTrans
          components={{ b: <b /> }}
          i18nKey="UnlinkAccountMessage"
          t={t}
          values={{ provider: options.displayName }}
        />
      </Text>
    ),
    onConfirm: () => confirmUnlinkProvider(options),
    title: (
      <ModalTitle icon={<IconUnlink size={20} stroke={1.5} />} text={t("UnlinkAccountTitle")} />
    ),
  });
}

export function openDeleteAccountConfirm(options: {
  deleteAccount: (stepUpToken: string) => Promise<void>;
  t: TranslateFn<"SettingsPage", "DataManagement">;
  tCommon: TranslateFn<"common">;
}): void {
  const { t, tCommon } = options;

  openStandardConfirmModal({
    cancelLabel: t("DeleteCancelButton"),
    confirmColor: "red",
    confirmLabel: t("DeleteConfirmButton"),
    confirmLeftSection: <IconTrash size={16} />,
    message: (
      <Text size="sm">
        <TypedTrans components={{ b: <b /> }} i18nKey="DeleteConfirmMessage" t={t} />
      </Text>
    ),
    onConfirm: async () => {
      try {
        notifications.show(
          loadingNotificationTemplate({
            description: t("PleaseWait"),
            id: "delete-account",
            title: t("DeletingAccount"),
          }),
        );

        await options.deleteAccount(await mintStepUpNonce());
        // Ending the session also closes the loading notification.
        await endSession({ reason: "account_deleted" });
      } catch (error) {
        // The transport already ends the session, for example after a deletion in another tab.
        if (sessionEndReasonFromError(error)) {
          return;
        }
        notifications.update(
          errorNotificationTemplate({
            description: getUserFacingError(error, tCommon),
            id: "delete-account",
            title: t("CouldNotDeleteAccount"),
          }),
        );
      }
    },
    title: (
      <ModalTitle
        icon={<IconAlertCircle size={24} />}
        isDangerous={true}
        text={t("DeleteConfirmTitle")}
      />
    ),
  });
}

export function openRevokeApiKeyConfirm(options: {
  id: string;
  label: string;
  revokeApiKey: (id: string, stepUpToken: string) => Promise<void>;
  t: TranslateFn<"SettingsPage", "ApiKeys">;
  tCommon: TranslateFn<"common">;
}): void {
  const { t, tCommon } = options;

  openStandardConfirmModal({
    cancelLabel: tCommon("confirm.noCancel"),
    confirmColor: "red",
    confirmLabel: tCommon("confirm.yesDelete"),
    confirmLeftSection: <IconTrash size={16} />,
    message: <Text size="sm">{t("DeleteMessage")}</Text>,
    onConfirm: async () => {
      try {
        const token = await mintStepUpNonce();
        await options.revokeApiKey(options.id, token);
      } catch (error) {
        notifications.show(
          errorNotificationTemplate({
            description: getUserFacingError(error, tCommon),
            title: t("CouldNotRevoke"),
          }),
        );
      }
    },
    title: (
      <ModalTitle
        icon={<IconAlertCircle size={24} />}
        isDangerous
        text={t("DeleteTitle", { label: options.label })}
      />
    ),
  });
}

export function openRevokeMcpConsentConfirm(options: {
  clientName: string;
  id: string;
  revokeConsent: (id: string, stepUpToken: string) => Promise<void>;
  t: TranslateFn<"SettingsPage", "AiAssistants">;
  tCommon: TranslateFn<"common">;
}): void {
  const { t, tCommon } = options;

  openStandardConfirmModal({
    cancelLabel: tCommon("confirm.noCancel"),
    confirmColor: "red",
    confirmLabel: t("RevokeConfirm"),
    confirmLeftSection: <IconTrash size={16} />,
    message: <Text size="sm">{t("RevokeMessage")}</Text>,
    onConfirm: async () => {
      try {
        const token = await mintStepUpNonce();
        await options.revokeConsent(options.id, token);
      } catch (error) {
        notifications.show(
          errorNotificationTemplate({
            description: getUserFacingError(error, tCommon),
            title: t("CouldNotRevoke"),
          }),
        );
      }
    },
    title: (
      <ModalTitle
        icon={<IconAlertCircle size={24} />}
        isDangerous
        text={t("RevokeTitle", { name: options.clientName })}
      />
    ),
  });
}
