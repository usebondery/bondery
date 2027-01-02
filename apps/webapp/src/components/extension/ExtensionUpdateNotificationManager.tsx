"use client";

import { CHROME_EXTENSION_URL, isVersionBelow } from "@bondery/helpers";
import { detachPromise } from "@bondery/helpers/async";
import { readJson } from "@bondery/helpers/boundary";
import { StatusNotificationContent, statusNotificationTemplate } from "@bondery/mantine-next";
import { Button } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPuzzle } from "@tabler/icons-react";
import { useEffect } from "react";
import { z } from "zod";
import { clientApiFetch } from "@/lib/api/client";
import { detectBonderyChromeExtension } from "@/lib/extension/detectBonderyChromeExtension";
import { statusNotificationsStore } from "@/lib/extension/statusNotificationsStore";
import { useExtensionVersionCheckTranslations } from "@/lib/i18n/generated/hooks";

const EXTENSION_UPDATE_ID = "extension-update";

const extensionManifestSchema = z.object({
  extension: z.object({ latestVersion: z.string().optional(), minVersion: z.string() }),
});

/**
 * Detects the installed Chrome extension version on mount, compares it
 * against `latestVersion` from the API extension manifest (current production
 * CalVer), and shows a persistent red notification when a store update is available.
 * `minVersion` remains the API 426 floor, not this banner.
 *
 * Mount once in the authenticated app layout.
 */
export function ExtensionUpdateNotificationManager() {
  const t = useExtensionVersionCheckTranslations();

  useEffect(() => {
    let cancelled = false;

    async function check() {
      const detection = await detectBonderyChromeExtension();
      if (cancelled || detection.state !== "installed" || !detection.version) {
        return;
      }

      try {
        const res = await clientApiFetch("/api/extension/manifest");
        if (!res.ok) {
          return;
        }

        const { extension } = await readJson(
          res,
          extensionManifestSchema,
          "GET /api/extension/manifest",
        );
        const latestVersion = extension.latestVersion ?? extension.minVersion;
        if (cancelled) {
          return;
        }

        if (isVersionBelow(detection.version, latestVersion)) {
          function openExtensionsPage() {
            const requestId = crypto.randomUUID();

            const promise = new Promise<boolean>((resolve) => {
              const timeoutId = window.setTimeout(() => {
                window.removeEventListener("message", onAck);
                resolve(false);
              }, 1500);

              function onAck(event: MessageEvent) {
                if (
                  event.source === window &&
                  event.origin === window.location.origin &&
                  event.data?.type === "BONDERY_OPEN_EXTENSIONS_PAGE_ACK" &&
                  event.data?.requestId === requestId
                ) {
                  clearTimeout(timeoutId);
                  window.removeEventListener("message", onAck);
                  resolve(true);
                }
              }

              window.addEventListener("message", onAck);
            });

            window.postMessage(
              { requestId, type: "BONDERY_OPEN_EXTENSIONS_PAGE" },
              window.location.origin,
            );

            detachPromise(
              promise.then((handled) => {
                if (!handled) {
                  window.open(CHROME_EXTENSION_URL, "_blank", "noopener,noreferrer");
                }
              }),
            );
          }

          notifications.show(
            statusNotificationTemplate({
              color: "red",
              id: EXTENSION_UPDATE_ID,
              message: (
                <StatusNotificationContent
                  actions={
                    <Button
                      color="red"
                      leftSection={<IconPuzzle size={12} />}
                      onClick={openExtensionsPage}
                      size="xs"
                    >
                      {t("UpdateButton")}
                    </Button>
                  }
                >
                  {t("WebappNotificationDescription")}
                </StatusNotificationContent>
              ),
              title: t("WebappNotificationTitle"),
            }),
            statusNotificationsStore,
          );
        }
      } catch {
        // Network errors are non-fatal
      }
    }

    detachPromise(check());

    return () => {
      cancelled = true;
      notifications.hide(EXTENSION_UPDATE_ID, statusNotificationsStore);
    };
  }, [t]);

  return null;
}
