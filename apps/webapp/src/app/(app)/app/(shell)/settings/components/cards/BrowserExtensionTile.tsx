"use client";

import { TileCard } from "@bondery/mantine-next";
import { Box, ThemeIcon } from "@mantine/core";
import { IconBrowser } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { detectBonderyChromeExtension } from "@/lib/extension/detectBonderyChromeExtension";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { openChromeExtensionModal } from "../modals/openChromeExtensionModal";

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
