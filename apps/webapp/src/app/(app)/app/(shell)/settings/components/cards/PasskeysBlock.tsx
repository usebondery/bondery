"use client";

import { getAuthUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import { PASSKEY_LIMITS } from "@bondery/schemas";
import { Box, Button, Skeleton, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAlertCircle,
  IconFingerprint,
  IconPencil,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { captureEvent } from "@/lib/analytics/client";
import {
  type AaguidCatalog,
  loadVendoredAaguidCatalog,
  lookupAaguidCatalogName,
  lookupAaguidIcons,
  lookupBetterAuthAuthenticatorName,
} from "@/lib/auth/aaguid-catalog";
import { createWebappAuthClient } from "@/lib/auth/client";
import { isWebAuthnSupported } from "@/lib/auth/passkey-support";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { runAddPasskeyCeremony } from "@/lib/auth/runAddPasskeyCeremony";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { formatLastUsedAtWithFormatter, useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import {
  type PasskeyRecord,
  passkeyLastUsedAtIso,
  usePasskeysQuery,
} from "@/lib/query/hooks/usePasskeys";
import { settingsKeys } from "@/lib/query/keys";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { ConnectionRow } from "../layout/ConnectionRow";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";
import { openRenameModal } from "../modals/openRenameModal";
import { CONNECTION_ICON_PX, ConnectionIconImg, ROW_ACTION_ICON_SIZE } from "./ConnectionIconImg";

type PasskeyRowProps = {
  catalog: AaguidCatalog | null;
  fallbackName: string;
  lastUsedLabel: string;
  onDeleted: () => void;
  onRenamed: (name: string) => void;
  passkey: PasskeyRecord;
};

function PasskeyRowIcon({
  aaguid,
  catalog,
}: {
  aaguid?: string | null;
  catalog: AaguidCatalog | null;
}) {
  const icons = catalog ? lookupAaguidIcons(catalog, aaguid) : null;
  if (!icons) {
    return <IconFingerprint size={CONNECTION_ICON_PX} stroke={1.5} />;
  }

  const { iconDark, iconLight } = icons;
  if (iconLight && iconDark) {
    return (
      <>
        <Box darkHidden>
          <ConnectionIconImg src={iconLight} />
        </Box>
        <Box lightHidden>
          <ConnectionIconImg src={iconDark} />
        </Box>
      </>
    );
  }

  const src = iconLight ?? iconDark;
  if (!src) {
    return <IconFingerprint size={CONNECTION_ICON_PX} stroke={1.5} />;
  }

  return <ConnectionIconImg src={src} />;
}

function PasskeyRow({
  catalog,
  fallbackName,
  lastUsedLabel,
  onDeleted,
  onRenamed,
  passkey,
}: PasskeyRowProps) {
  const t = useSettingsPageTranslations("Profile");
  const tConnections = useSettingsPageTranslations("Connections");
  const tCommon = useCommonTranslations();
  const runtimeConfig = useWebappRuntimeConfig();
  const authClient = createWebappAuthClient(runtimeConfig);
  const name = passkey.name?.trim() || fallbackName;

  const rename = async (nextName: string) => {
    try {
      const { error } = await authClient.passkey.updatePasskey({
        id: passkey.id,
        name: nextName,
      });
      if (error) {
        throw error;
      }
      onRenamed(nextName);
      captureEvent("account_settings:passkey_update");
      return true;
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getAuthUserFacingError(error, tCommon),
          title: t("Passkeys.CouldNotRename"),
        }),
      );
      return false;
    }
  };

  const catalogIcons = catalog ? lookupAaguidIcons(catalog, passkey.aaguid) : null;
  const iconTooltip =
    catalogIcons && catalog
      ? (lookupAaguidCatalogName(catalog, passkey.aaguid) ??
        lookupBetterAuthAuthenticatorName(passkey.aaguid) ??
        undefined)
      : undefined;

  const handleDelete = () => {
    openStandardConfirmModal({
      cancelLabel: tCommon("confirm.noCancel"),
      confirmColor: "red",
      confirmLabel: tCommon("confirm.yesDelete"),
      confirmLeftSection: <IconTrash size={16} />,
      message: <Text size="sm">{t("Passkeys.DeleteMessage")}</Text>,
      onConfirm: async () => {
        const { error } = await authClient.passkey.deletePasskey({ id: passkey.id });
        if (error) {
          notifications.show(
            errorNotificationTemplate({
              description: getAuthUserFacingError(error, tCommon),
              title: t("Passkeys.CouldNotDelete"),
            }),
          );
          return;
        }
        captureEvent("account_settings:passkey_delete");
        onDeleted();
      },
      title: (
        <ModalTitle
          icon={<IconAlertCircle size={24} />}
          isDangerous
          text={t("Passkeys.DeleteTitle", { name })}
        />
      ),
    });
  };
  return (
    <ConnectionRow
      actions={[
        {
          icon: <IconPencil size={ROW_ACTION_ICON_SIZE} />,
          key: "rename",
          label: tConnections("Rename"),
          onClick: () =>
            openRenameModal({
              fieldLabel: t("Passkeys.NameField"),
              maxLength: PASSKEY_LIMITS.nameMaxLength,
              name,
              onRename: rename,
              title: tConnections("Rename"),
            }),
        },
        {
          color: "red",
          icon: <IconTrash size={ROW_ACTION_ICON_SIZE} />,
          key: "delete",
          label: tCommon("actions.delete"),
          onClick: handleDelete,
        },
      ]}
      detail={lastUsedLabel}
      icon={<PasskeyRowIcon aaguid={passkey.aaguid} catalog={catalog} />}
      iconTooltip={nonEmpty(iconTooltip)}
      name={name}
    />
  );
}

const subscribeToNothing = () => () => undefined;

export function PasskeysBlock() {
  const t = useSettingsPageTranslations("Profile");
  const tCommon = useCommonTranslations();
  const queryClient = useQueryClient();
  const formatter = useDateFormatter();
  const runtimeConfig = useWebappRuntimeConfig();
  const authClient = createWebappAuthClient(runtimeConfig);
  const { data: passkeys = [], error, isError, isLoading } = usePasskeysQuery();
  // The server cannot know, so it renders the button disabled.
  const webAuthnSupported = useSyncExternalStore(
    subscribeToNothing,
    isWebAuthnSupported,
    () => false,
  );
  const [isAdding, setIsAdding] = useState(false);
  const [catalog, setCatalog] = useState<AaguidCatalog | null>(null);

  useEffect(() => {
    let cancelled = false;
    detachPromise(
      loadVendoredAaguidCatalog().then((loaded) => {
        if (!cancelled) {
          setCatalog(loaded);
        }
      }),
      () => {
        if (!cancelled) {
          setCatalog({});
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const atLimit = passkeys.length >= PASSKEY_LIMITS.maxPerUser;
  const resolveTooltipLabel = () => {
    if (atLimit) {
      return t("Passkeys.LimitReached");
    }
    if (webAuthnSupported) {
      return;
    }
    return t("Passkeys.UnsupportedTooltip");
  };
  const tooltipLabel = resolveTooltipLabel();

  const lastUsedLabel = (passkey: PasskeyRecord) =>
    formatLastUsedAtWithFormatter(passkeyLastUsedAtIso(passkey), formatter, {
      lastUsed: (time) => t("Passkeys.LastUsed", { time }),
      lessThanMinuteAgo: t("Passkeys.LessThanMinuteAgo"),
      neverUsed: t("Passkeys.NeverUsed"),
    });

  const runCeremony = async () =>
    runAddPasskeyCeremony({
      authClient,
      catalog,
      createErrorDescription: t("Passkeys.CreateErrorDescription"),
      createErrorTitle: t("Passkeys.CreateErrorTitle"),
      fallbackName: t("Passkeys.FallbackName"),
      nameTemplate: ({ browser, os }) => t("Passkeys.NameTemplate", { browser, os }),
      queryClient,
      tCommon,
    });

  const handleAdd = async () => {
    if (atLimit || !webAuthnSupported || isAdding) {
      return;
    }

    setIsAdding(true);
    try {
      const stepped = await ensureFreshIdentity({ purpose: "add_passkey" });
      if (stepped !== "fresh") {
        return;
      }

      const result = await runCeremony();
      if (result !== "session_stale") {
        return;
      }

      const retryStep = await ensureFreshIdentity({ purpose: "add_passkey" });
      if (retryStep !== "fresh") {
        return;
      }
      await runCeremony();
    } finally {
      setIsAdding(false);
    }
  };

  const addButton = (
    <Tooltip disabled={!tooltipLabel} label={tooltipLabel}>
      <span>
        <Button
          disabled={atLimit || !webAuthnSupported}
          leftSection={<IconPlus size={16} />}
          loading={isAdding}
          onClick={() => detachPromise(handleAdd())}
          size="sm"
          variant="outline"
        >
          {t("Passkeys.Add")}
        </Button>
      </span>
    </Tooltip>
  );

  const resolveValue = () => {
    if (isLoading) {
      return (
        <SettingsBlock>
          <Skeleton height={36} radius="md" />
        </SettingsBlock>
      );
    }
    if (isError) {
      return (
        <SettingsBlock>
          <Text c="dimmed" size="sm">
            {getAuthUserFacingError(error, tCommon)}
          </Text>
        </SettingsBlock>
      );
    }
    if (passkeys.length === 0) {
      return (
        <SettingsBlock>
          <Text c="dimmed" size="sm">
            {t("Passkeys.EmptyTitle")}
          </Text>
        </SettingsBlock>
      );
    }
    return passkeys.map((passkey) => (
      <PasskeyRow
        catalog={catalog}
        fallbackName={t("Passkeys.FallbackName")}
        key={passkey.id}
        lastUsedLabel={lastUsedLabel(passkey)}
        onDeleted={() => {
          queryClient.setQueryData<PasskeyRecord[]>(settingsKeys.passkeys(), (current) =>
            (current ?? []).filter((item) => item.id !== passkey.id),
          );
        }}
        onRenamed={(nextName) => {
          queryClient.setQueryData<PasskeyRecord[]>(settingsKeys.passkeys(), (current) => {
            const next: PasskeyRecord[] = [];
            for (const item of current ?? []) {
              next.push(item.id === passkey.id ? { ...item, name: nextName } : item);
            }
            return next;
          });
        }}
        passkey={passkey}
      />
    ));
  };
  return (
    <SettingsGroup
      action={addButton}
      description={t("Passkeys.Description")}
      title={t("Passkeys.Title")}
    >
      {resolveValue()}
    </SettingsGroup>
  );
}
