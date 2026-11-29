"use client";

import { TileCard } from "@bondery/mantine-next";
import { Box, ThemeIcon } from "@mantine/core";
import { IconAddressBook, IconBrowser, IconDeviceDesktop, IconSparkles } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { detectBonderyChromeExtension } from "@/lib/extension/detectBonderyChromeExtension";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useCarddavQuery } from "@/lib/query/hooks/useCarddav";
import { useMcpConsentsQuery } from "@/lib/query/hooks/useMcpConsents";
import { openCardDavModal } from "../modals/openCardDavModal";
import { openChromeExtensionModal } from "../modals/openChromeExtensionModal";
import { openMcpModal } from "../modals/openMcpModal";
import { openPwaInstallModal } from "../modals/openPwaInstallModal";

const CARDDAV_HASH = "#carddav";

/** Survives a Strict Mode remount so the hash opens one modal. A real leave clears it. */
let openedCardDavHashKey: string | undefined;

/**
 * Browser extension tile.
 *
 * Once installed the surface turns success green and the button reports the state instead of
 * offering an action, because there is nothing left to do from here.
 */
export function BrowserExtensionTile() {
  const t = useSettingsPageTranslations("Integration");
  const [isInstalled, setIsInstalled] = useState(false);
  const [suppressTooltip, setSuppressTooltip] = useState(false);

  useEffect(() => {
    let isMounted = true;

    detectBonderyChromeExtension()
      .then((result) => {
        if (isMounted) {
          setIsInstalled(result.state === "installed");
        }
      })
      .catch(() => {
        // An undetectable extension keeps the tile in its install state.
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <Box
      onMouseLeave={() => {
        setSuppressTooltip(false);
      }}
    >
      <TileCard
        action={
          isInstalled
            ? {
                isDisabled: true,
                label: t("Installed"),
                tooltip: t("InstalledTooltip"),
                variant: "default",
              }
            : {
                label: t("InstallAction"),
                onClick: () => {
                  setSuppressTooltip(true);
                  openChromeExtensionModal();
                },
              }
        }
        icon={
          <ThemeIcon radius="md" size={32} variant="filled">
            <IconBrowser size={19} stroke={1.7} />
          </ThemeIcon>
        }
        title={t("BrowserExtension")}
        tone={isInstalled ? "success" : "default"}
        // An installed tile already explains itself through its button tooltip.
        tooltip={isInstalled || suppressTooltip ? undefined : t("BrowserExtensionTileTooltip")}
      />
    </Box>
  );
}

/** Desktop app (PWA) tile. Same installed treatment as the extension tile. */
export function DesktopAppTile() {
  const t = useSettingsPageTranslations("Integration");
  const { isChromiumDesktop, isPWAInstalled, isInstalledFromBrowser, install } = usePWAInstall();
  const isInstalled = isPWAInstalled || isInstalledFromBrowser;
  const [suppressTooltip, setSuppressTooltip] = useState(false);

  return (
    <Box
      onMouseLeave={() => {
        setSuppressTooltip(false);
      }}
    >
      <TileCard
        action={
          isInstalled
            ? {
                isDisabled: true,
                label: t("Installed"),
                tooltip: t("DesktopAppInstalledTooltip"),
                variant: "default",
              }
            : {
                label: t("InstallAction"),
                onClick: () => {
                  setSuppressTooltip(true);
                  openPwaInstallModal({ install, isChromiumDesktop });
                },
              }
        }
        icon={
          <ThemeIcon radius="md" size={32} variant="filled">
            <IconDeviceDesktop size={19} stroke={1.7} />
          </ThemeIcon>
        }
        title={t("DesktopApp")}
        tone={isInstalled ? "success" : "default"}
        // An installed tile already explains itself through its button tooltip.
        tooltip={isInstalled || suppressTooltip ? undefined : t("DesktopAppTileTooltip")}
      />
    </Box>
  );
}

/** MCP tile. Always actionable: it opens the client list and the connection details. */
export function McpTile({ apiBaseUrl }: { apiBaseUrl?: string }) {
  const t = useSettingsPageTranslations("Integration");
  const tAiAssistants = useSettingsPageTranslations("AiAssistants");
  const consents = useMcpConsentsQuery(true).data;
  const hasConsents = consents !== undefined && consents.length > 0;
  const [suppressTooltip, setSuppressTooltip] = useState(false);

  return (
    <Box
      onMouseLeave={() => {
        setSuppressTooltip(false);
      }}
    >
      <TileCard
        action={{
          label: t("ManageAction"),
          onClick: () => {
            if (apiBaseUrl) {
              setSuppressTooltip(true);
              openMcpModal({ apiBaseUrl });
            }
          },
        }}
        icon={
          <ThemeIcon radius="md" size={32} variant="filled">
            <IconSparkles size={19} stroke={1.7} />
          </ThemeIcon>
        }
        isDisabled={!apiBaseUrl}
        title={tAiAssistants("Title")}
        tone={hasConsents ? "success" : "default"}
        tooltip={suppressTooltip ? undefined : tAiAssistants("TileTooltip")}
      />
    </Box>
  );
}

/**
 * CardDAV tile. It renders only when this deployment offers CardDAV, which the API reports
 * in `GET /me/carddav`. The tile turns success green once a device has synced. The hash
 * `#carddav` opens the setup modal, as `#ai-assistants` opens the MCP modal.
 */
export function CardDavTile() {
  const t = useSettingsPageTranslations("Integration");
  const tCardDav = useSettingsPageTranslations("CardDav");
  const carddav = useCarddavQuery().data;
  const isEnabled = carddav?.enabled === true;

  useEffect(() => {
    if (!isEnabled || window.location.hash !== CARDDAV_HASH) {
      return;
    }
    const locationKey = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (openedCardDavHashKey === locationKey) {
      return;
    }
    openedCardDavHashKey = locationKey;
    openCardDavModal();
  }, [isEnabled]);

  useEffect(
    () => () => {
      // A real leave clears the guard. Strict Mode remounts run this cleanup too, so the
      // reset waits one tick and the remounted effect sees the key first.
      window.setTimeout(() => {
        openedCardDavHashKey = undefined;
      }, 0);
    },
    [],
  );

  if (!carddav?.enabled) {
    return null;
  }

  const hasDevices = carddav.devices.length > 0;
  const hasSynced = carddav.devices.some((device) => device.lastSyncedAt !== null);

  return (
    <TileCard
      action={{
        label: hasDevices ? t("ManageAction") : tCardDav("SetUpAction"),
        onClick: () => openCardDavModal(),
      }}
      icon={
        <ThemeIcon radius="md" size={32} variant="filled">
          <IconAddressBook size={19} stroke={1.7} />
        </ThemeIcon>
      }
      title="CardDAV"
      tone={hasSynced ? "success" : "default"}
      tooltip={tCardDav("TileTooltip")}
    />
  );
}
