"use client";

import { GITHUB_REPO_WEB_URL } from "@bondery/helpers/globals/paths";
import { CopyButton, ExternalLink, ModalFooter, ModalTitle } from "@bondery/mantine-next";
import type { BridgeDownload, BridgeManifest } from "@bondery/schemas/bridge";
import { Anchor, Button, Group, Skeleton, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconAlertTriangle } from "@tabler/icons-react";
import { captureBridgeDownloadClick } from "@/lib/analytics/bridge";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import type { DesktopOs } from "./sync-presentation";

const RELEASES_URL = `${GITHUB_REPO_WEB_URL}/releases`;

function InstallStepsTitle() {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  return <ModalTitle icon={<IconAlertTriangle size={22} />} text={t("InstallTitle")} />;
}

function InstallStepsBody({ modalId }: { modalId: string }) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  const tCommon = useCommonTranslations();
  const { closeModal } = useModalDismiss(modalId, false);

  return (
    <Stack gap="md">
      <Text size="sm">{t("InstallBrowser")}</Text>
      <Text size="sm">{t("InstallSmartScreen")}</Text>
      <ModalFooter actionLabel={tCommon("a11y.close")} onAction={closeModal} />
    </Stack>
  );
}

function openInstallStepsModal(): void {
  const modalId = createModalId("sync-install");
  modals.open({
    children: <InstallStepsBody modalId={modalId} />,
    modalId,
    title: <InstallStepsTitle />,
  });
}

function DownloadControl({
  download,
  label,
  newTabLabel,
  primary,
}: {
  download: BridgeDownload;
  label: string;
  newTabLabel: string;
  primary: boolean;
}) {
  return (
    <ExternalLink
      fw={primary ? 600 : undefined}
      href={download.url}
      newTabLabel={newTabLabel}
      onClick={() => captureBridgeDownloadClick(download.kind)}
      showFavicon={false}
      size="sm"
    >
      {label}
    </ExternalLink>
  );
}

function SyncDownloadBlock({
  client,
  manifest,
  manifestLoading,
  onRetryManifest,
  showServerAddress,
  webappUrl,
}: {
  client: { os: DesktopOs; phone: boolean } | null;
  manifest: BridgeManifest | null | undefined;
  manifestLoading: boolean;
  onRetryManifest: () => void;
  showServerAddress: boolean;
  webappUrl: string;
}) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  const tCommon = useCommonTranslations();
  const downloads = manifest?.downloads ?? [];
  const mac = downloads.find((item) => item.kind === "dmg");
  const windows =
    downloads.find((item) => item.kind === "microsoft-store") ??
    downloads.find((item) => item.kind === "appinstaller");
  const hasDownloads = Boolean(mac || windows);
  const waitingForClient = hasDownloads && client === null;

  return (
    <Stack gap="sm">
      {manifestLoading || waitingForClient ? <Skeleton height={36} radius="sm" /> : null}
      {!manifestLoading && manifest === null ? (
        <Stack gap="xs">
          <Text size="sm">{t("ManifestError")}</Text>
          <Group gap="sm">
            <Button onClick={onRetryManifest} variant="light">
              {tCommon("actions.retry")}
            </Button>
            <ExternalLink
              href={RELEASES_URL}
              newTabLabel={tCommon("a11y.opensInNewTab")}
              showFavicon={false}
              size="sm"
            >
              {t("ReleasesFallback")}
            </ExternalLink>
          </Group>
        </Stack>
      ) : null}
      {!manifestLoading && manifest && !hasDownloads ? (
        <Text data-testid="sync-unavailable" size="sm">
          {t("NotYetAvailable")}
        </Text>
      ) : null}
      {!manifestLoading && manifest && hasDownloads && client?.phone ? (
        <Text data-testid="sync-phone" size="sm">
          {t("PhoneNote")}
        </Text>
      ) : null}
      {!manifestLoading && manifest && hasDownloads && client && !client.phone ? (
        <Stack gap="xs">
          <Group gap="md">
            <DownloadPair clientOs={client.os} mac={mac} t={t} windows={windows} />
          </Group>
          {windows ? (
            <Text c="dimmed" size="xs">
              {t("WindowsNote")}{" "}
              <Anchor component="button" onClick={openInstallStepsModal} size="xs" type="button">
                {t("HowToInstall")}
              </Anchor>
            </Text>
          ) : null}
        </Stack>
      ) : null}
      {showServerAddress ? (
        <Group gap="xs" wrap="nowrap">
          <Text data-testid="sync-server-address" size="sm">
            {t("SelfHostedLabel")} {webappUrl}
          </Text>
          <CopyButton
            copiedLabel={t("CopiedAddress")}
            copyLabel={t("CopyAddress")}
            value={webappUrl}
          />
        </Group>
      ) : null}
    </Stack>
  );
}

function DownloadPair({
  clientOs,
  mac,
  t,
  windows,
}: {
  clientOs: DesktopOs;
  mac: BridgeDownload | undefined;
  t: ReturnType<typeof useSettingsPageTranslations>;
  windows: BridgeDownload | undefined;
}) {
  const onlyMac = Boolean(mac && !windows);
  const onlyWindows = Boolean(windows && !mac);
  const macPrimary = onlyMac || clientOs === "macos";
  const windowsPrimary = onlyWindows || clientOs === "windows";
  const macFirst = clientOs !== "windows";
  const tCommon = useCommonTranslations();
  const newTabLabel = tCommon("a11y.opensInNewTab");
  const macControl = mac ? (
    <DownloadControl
      download={mac}
      label={t("DownloadMac")}
      newTabLabel={newTabLabel}
      primary={macPrimary}
    />
  ) : null;
  const windowsControl = windows ? (
    <DownloadControl
      download={windows}
      label={t("DownloadWindows")}
      newTabLabel={newTabLabel}
      primary={windowsPrimary}
    />
  ) : null;

  return macFirst ? (
    <>
      {macControl}
      {windowsControl}
    </>
  ) : (
    <>
      {windowsControl}
      {macControl}
    </>
  );
}

export { SyncDownloadBlock };
