"use client";

import { getAuthUserFacingError, getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import type {
  ApiKeyListItem,
  CarddavDevice,
  McpConsentListItem,
  UserIdentity,
} from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { notifications } from "@mantine/notifications";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { openDisconnectCardDavDeviceConfirm } from "@/app/(app)/app/(shell)/settings/cardDavActions";
import { openApiKeyModal } from "@/app/(app)/app/(shell)/settings/components/modals/openApiKeyModal";
import { openCardDavModal } from "@/app/(app)/app/(shell)/settings/components/modals/openCardDavModal";
import {
  openDeleteAccountConfirm,
  openRevokeApiKeyConfirm,
  openRevokeMcpConsentConfirm,
  openUnlinkProviderConfirm,
  runLinkSocialProvider,
} from "@/app/(app)/app/(shell)/settings/settingsAuthActions";
import { getCarddavSettings } from "@/lib/api/domains/carddav";
import { createWebappAuthClient } from "@/lib/auth/client";
import {
  baIdentityMatchesBff,
  buildReconfirmCallbackUrl,
  CONFIRM_ACTION_PARAM,
  CONFIRM_TARGET_PARAM,
  checkBetterAuthSession,
  isSessionStaleError,
  parseConfirmTarget,
  parseReconfirmPurpose,
  type ReconfirmPurpose,
  stripReconfirmSearchParam,
} from "@/lib/auth/reconfirm";
import { runAddPasskeyCeremony } from "@/lib/auth/runAddPasskeyCeremony";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { getWebappRuntimeConfigSync } from "@/lib/platform/runtimeConfig.client";
import { useDeleteApiKeyMutation } from "@/lib/query/hooks/useApiKeys";
import { useDeleteCarddavDeviceMutation } from "@/lib/query/hooks/useCarddav";
import { useRevokeMcpConsentMutation } from "@/lib/query/hooks/useMcpConsents";
import { useDeleteAccountMutation, useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { invalidateSettings } from "@/lib/query/invalidation";
import { settingsKeys } from "@/lib/query/keys";

function stripReconfirmFromLocation(): void {
  const next = stripReconfirmSearchParam(window.location.href);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next === current) {
    return;
  }
  window.history.replaceState(null, "", next);
}

/**
 * Loads the current devices. Reports a failed load itself and returns null, but lets a stale
 * session through, because the caller sends that one back to the identity check.
 */
async function loadCarddavDevices(options: {
  queryClient: QueryClient;
  tCardDav: TranslateFn<"SettingsPage", "CardDav">;
  tCommon: TranslateFn<"common">;
}): Promise<CarddavDevice[] | null> {
  try {
    const carddav = await options.queryClient.fetchQuery({
      queryFn: getCarddavSettings,
      queryKey: settingsKeys.carddav(),
      staleTime: 0,
    });
    return carddav.devices;
  } catch (error) {
    if (isSessionStaleError(error)) {
      throw error;
    }
    notifications.show(
      errorNotificationTemplate({
        description: getUserFacingError(error, options.tCommon),
        title: options.tCardDav("CouldNotLoadDevices"),
      }),
    );
    return null;
  }
}

async function runResumedAction(options: {
  deleteAccount: (token: string) => Promise<void>;
  identities: UserIdentity[];
  providers: string[];
  purpose: ReconfirmPurpose;
  queryClient: QueryClient;
  removeCarddavDevice: (id: string, stepUpToken: string) => Promise<void>;
  revokeApiKey: (id: string, stepUpToken: string) => Promise<void>;
  revokeMcpConsent: (id: string, stepUpToken: string) => Promise<void>;
  tAiAssistants: TranslateFn<"SettingsPage", "AiAssistants">;
  tApiKeys: TranslateFn<"SettingsPage", "ApiKeys">;
  tCardDav: TranslateFn<"SettingsPage", "CardDav">;
  tCommon: TranslateFn<"common">;
  tData: TranslateFn<"SettingsPage", "DataManagement">;
  tIntegration: TranslateFn<"SettingsPage", "Integration">;
  tProfile: TranslateFn<"SettingsPage", "Profile">;
  targetId: string | null;
}): Promise<undefined | "stay"> {
  const { purpose } = options;

  switch (purpose) {
    case "add_passkey": {
      const result = await runAddPasskeyCeremony({
        authClient: createWebappAuthClient(),
        createErrorDescription: options.tProfile("Passkeys.CreateErrorDescription"),
        createErrorTitle: options.tProfile("Passkeys.CreateErrorTitle"),
        fallbackName: options.tProfile("Passkeys.FallbackName"),
        nameTemplate: ({ browser, os }) =>
          options.tProfile("Passkeys.NameTemplate", { browser, os }),
        queryClient: options.queryClient,
        tCommon: options.tCommon,
      });
      if (result === "session_stale") {
        throw Object.assign(new Error("SESSION_NOT_FRESH"), { code: "SESSION_NOT_FRESH" });
      }
      if (result !== "ok") {
        return "stay";
      }
      return;
    }
    case "link_github":
    case "link_linkedin": {
      const provider = purpose === "link_github" ? "github" : "linkedin";
      try {
        await runLinkSocialProvider(provider);
      } catch (error) {
        notifications.show(
          errorNotificationTemplate({
            description: getAuthUserFacingError(error, options.tCommon),
            title: options.tIntegration("CouldNotLink"),
          }),
        );
      }
      return;
    }
    case "unlink_github":
    case "unlink_linkedin": {
      const provider = purpose === "unlink_github" ? "github" : "linkedin";
      if (options.providers.length <= 1) {
        notifications.show(
          errorNotificationTemplate({
            description: options.tIntegration("MustHaveOneMethod"),
            title: options.tIntegration("CannotUnlink"),
          }),
        );
        return;
      }
      openUnlinkProviderConfirm({
        displayName:
          provider === "github" ? options.tIntegration("GitHub") : options.tIntegration("LinkedIn"),
        identities: options.identities,
        onUnlinked: () => {
          detachPromise(invalidateSettings(options.queryClient));
        },
        provider,
        t: options.tProfile,
        tCommon: options.tCommon,
      });
      return;
    }
    case "create_api_key": {
      openApiKeyModal({
        apiBaseUrl: getWebappRuntimeConfigSync().apiBaseUrl,
        onCreated: () => {
          // no-op: the API keys list query invalidates after create
        },
      });
      return;
    }
    case "revoke_api_key": {
      if (!options.targetId) {
        return;
      }
      const apiKeys =
        options.queryClient.getQueryData<ApiKeyListItem[]>(settingsKeys.apiKeys()) ?? [];
      const key = apiKeys.find((item) => item.id === options.targetId);
      openRevokeApiKeyConfirm({
        id: options.targetId,
        label: key?.label ?? options.targetId,
        revokeApiKey: options.revokeApiKey,
        t: options.tApiKeys,
        tCommon: options.tCommon,
      });
      return;
    }
    case "revoke_mcp_consent": {
      if (!options.targetId) {
        return;
      }
      const consents =
        options.queryClient.getQueryData<McpConsentListItem[]>(settingsKeys.mcpConsents()) ?? [];
      const consent = consents.find((item) => item.id === options.targetId);
      openRevokeMcpConsentConfirm({
        clientName: consent?.clientName ?? options.targetId,
        id: options.targetId,
        revokeConsent: options.revokeMcpConsent,
        t: options.tAiAssistants,
        tCommon: options.tCommon,
      });
      return;
    }
    case "create_carddav_device": {
      openCardDavModal({ initialStep: "name" });
      return;
    }
    case "rotate_carddav_device":
    case "revoke_carddav_device": {
      const devices = await loadCarddavDevices(options);
      if (!devices) {
        return;
      }
      const device = devices.find((item) => item.id === options.targetId);
      if (!device) {
        // Another session removed the device. Show the current list.
        openCardDavModal();
        return;
      }
      if (purpose === "rotate_carddav_device") {
        openCardDavModal({ rotateDevice: { id: device.id, name: device.name } });
        return;
      }
      openCardDavModal();
      openDisconnectCardDavDeviceConfirm({
        id: device.id,
        name: device.name,
        removeDevice: options.removeCarddavDevice,
        t: options.tCardDav,
        tCommon: options.tCommon,
      });
      return;
    }
    case "delete_account": {
      openDeleteAccountConfirm({
        deleteAccount: options.deleteAccount,
        t: options.tData,
        tCommon: options.tCommon,
      });
      return;
    }
    default: {
      const _exhaustive: never = purpose;
      return _exhaustive;
    }
  }
}

export function ReconfirmResume() {
  const purposeRef = useRef<ReconfirmPurpose | null | undefined>(undefined);
  const targetRef = useRef<string | null>(null);
  const openedRef = useRef(false);
  const tProfile = useSettingsPageTranslations("Profile");
  const tData = useSettingsPageTranslations("DataManagement");
  const tIntegration = useSettingsPageTranslations("Integration");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const tCardDav = useSettingsPageTranslations("CardDav");
  const tAiAssistants = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const queryClient = useQueryClient();
  const { data: settingsResult } = useSettingsQuery();
  const deleteAccountMutation = useDeleteAccountMutation();
  const deleteApiKeyMutation = useDeleteApiKeyMutation();
  const deleteCarddavDeviceMutation = useDeleteCarddavDeviceMutation();
  const revokeMcpConsentMutation = useRevokeMcpConsentMutation();

  useEffect(() => {
    if (purposeRef.current !== undefined) {
      return;
    }
    const params = new URL(window.location.href).searchParams;
    purposeRef.current = parseReconfirmPurpose(params.get(CONFIRM_ACTION_PARAM));
    targetRef.current = parseConfirmTarget(params.get(CONFIRM_TARGET_PARAM));
    stripReconfirmFromLocation();
  }, []);

  useEffect(() => {
    const purpose = purposeRef.current;
    if (!purpose || openedRef.current || !settingsResult?.data) {
      return;
    }
    openedRef.current = true;

    const settings = settingsResult.data;
    const identities = settings.identities ?? [];
    const providers = settings.providers ?? [];
    const email = settings.email ?? "";
    const bffUserId = identities[0]?.user_id ?? null;
    const confirmUrl = buildReconfirmCallbackUrl(
      window.location.origin,
      purpose,
      targetRef.current,
    );

    detachPromise(
      (async () => {
        try {
          const ba = await checkBetterAuthSession();
          const match = baIdentityMatchesBff({
            baEmail: ba.email,
            baUserId: ba.id,
            bffEmail: email,
            bffUserId,
          });
          if (!match || !ba.isFresh) {
            window.location.assign(confirmUrl);
            return;
          }

          await runResumedAction({
            deleteAccount: (token) => deleteAccountMutation.mutateAsync(token),
            identities,
            providers,
            purpose,
            queryClient,
            removeCarddavDevice: (id, token) =>
              deleteCarddavDeviceMutation.mutateAsync({ id, stepUpToken: token }),
            revokeApiKey: (id, token) =>
              deleteApiKeyMutation.mutateAsync({ id, stepUpToken: token }),
            revokeMcpConsent: (id, token) =>
              revokeMcpConsentMutation.mutateAsync({ id, stepUpToken: token }),
            tAiAssistants,
            tApiKeys,
            targetId: targetRef.current,
            tCardDav,
            tCommon,
            tData,
            tIntegration,
            tProfile,
          });
        } catch (error) {
          if (isSessionStaleError(error)) {
            window.location.assign(confirmUrl);
            return;
          }
          notifications.show(
            errorNotificationTemplate({
              description: getAuthUserFacingError(error, tCommon),
              title: tProfile("CouldNotResumeAction"),
            }),
          );
        }
      })(),
    );
  }, [
    deleteAccountMutation,
    deleteApiKeyMutation,
    deleteCarddavDeviceMutation,
    queryClient,
    revokeMcpConsentMutation,
    settingsResult,
    tAiAssistants,
    tApiKeys,
    tCardDav,
    tCommon,
    tData,
    tIntegration,
    tProfile,
  ]);

  return null;
}
