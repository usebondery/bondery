"use client";

import { docHref } from "@bondery/helpers";
import {
  CopyableInput,
  errorNotificationTemplate,
  FDroidButton,
  GooglePlayButton,
  NumberedSteps,
  PlatformTabs,
  QrCode,
} from "@bondery/mantine-next";
import type { CarddavCredentials } from "@bondery/schemas";
import { Anchor, Box, Button, Group, Stack, Text } from "@mantine/core";
import { useOs } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { IconAddressBook, IconDownload, IconExternalLink } from "@tabler/icons-react";
import { captureEvent } from "@/lib/analytics/client";
import { buildDavx5Link } from "@/lib/carddav/davx5Link";
import { buildMobileconfig, downloadMobileconfig } from "@/lib/carddav/mobileconfig";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=at.bitfire.davdroid";
const F_DROID_URL = "https://f-droid.org/packages/at.bitfire.davdroid/";
const QR_SIZE_PX = 176;

type AppleVariant = "iphone_ipad" | "mac";

interface CardDavPlatformTabsProps {
  credentials: CarddavCredentials;
}

/** A copyable value. The label is the field name the client shows. */
function CredentialField({
  isSecret = false,
  label,
  value,
}: {
  isSecret?: boolean;
  label: string;
  value: string;
}) {
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const t = useSettingsPageTranslations("CardDav");

  return (
    <CopyableInput
      copiedLabel={tApiKeys("CopiedButton")}
      copyLabel={tApiKeys("CopyButton")}
      hideLabel={t("HideLabel")}
      isMonospace
      isSecret={isSecret}
      label={label}
      showLabel={t("ShowLabel")}
      value={value}
    />
  );
}

function TabDocsLink({ docId }: { docId: Parameters<typeof docHref>[0] }) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <Anchor href={docHref(docId)} rel="noopener noreferrer" size="sm" target="_blank">
      {t("LearnMoreTab")}
    </Anchor>
  );
}

function AppleTab({
  credentials,
  variant,
}: {
  credentials: CarddavCredentials;
  variant: AppleVariant;
}) {
  const t = useSettingsPageTranslations("CardDav");
  const isIphone = variant === "iphone_ipad";
  const { host } = new URL(credentials.serverUrl);

  const handleDownload = () => {
    try {
      downloadMobileconfig(
        buildMobileconfig({
          password: credentials.password,
          serverUrl: credentials.serverUrl,
          username: credentials.username,
        }),
      );
      captureEvent("carddav:profile_download", { client_platform: variant });
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: t("ProfileErrorDescription"),
          title: t("ProfileErrorTitle"),
        }),
      );
    }
  };

  const profileSteps = [
    {
      content: (
        <Stack gap="xs">
          <Box>
            <Button leftSection={<IconDownload size={16} />} onClick={handleDownload}>
              {t("ProfileDownloadButton")}
            </Button>
          </Box>
          <Text c="dimmed" size="xs">
            {t("ProfileUnverifiedHint")}
          </Text>
        </Stack>
      ),
      id: "download-profile",
    },
    {
      content: isIphone ? t("ProfileStepIphoneInstall") : t("ProfileStepMacInstall"),
      id: "install-profile",
    },
  ];

  const manualSteps = [
    {
      content: isIphone ? t("ManualStepIphoneOpen") : t("ManualStepMacOpen"),
      id: "open-settings",
    },
    {
      content: (
        <Stack gap="sm">
          <Text size="sm">{isIphone ? t("StepEnterValues") : t("ManualStepMacEnter")}</Text>
          <CredentialField label={t("ServerField")} value={host} />
          <CredentialField label={t("UserNameField")} value={credentials.username} />
          <CredentialField isSecret label={t("PasswordField")} value={credentials.password} />
        </Stack>
      ),
      id: "enter-values",
    },
  ];

  return (
    <Stack gap="md">
      <NumberedSteps steps={profileSteps} />
      <Text fw={500} size="sm">
        {t("ManualTitle")}
      </Text>
      <NumberedSteps steps={manualSteps} />
      <TabDocsLink docId={isIphone ? "bondery.carddav.iphone-ipad" : "bondery.carddav.mac"} />
    </Stack>
  );
}

function AndroidTab({ credentials }: { credentials: CarddavCredentials }) {
  const t = useSettingsPageTranslations("CardDav");
  const os = useOs();
  // The link holds the password. It exists only while this tab is open: PlatformTabs
  // renders one panel at a time, and the whole step is gone once the reveal ends.
  const link = buildDavx5Link(credentials);
  const isAndroidPhone = os === "android";

  const openButton = (
    <Box>
      <Button
        component="a"
        href={link}
        leftSection={<IconExternalLink size={16} />}
        variant={isAndroidPhone ? "filled" : "default"}
      >
        {t("OpenInDavx5Button")}
      </Button>
    </Box>
  );

  const qrCode = (
    <Group align="flex-start" gap="md" wrap="wrap">
      <QrCode size={QR_SIZE_PX} title={t("AndroidQrTitle")} value={link} />
      <Text c="dimmed" size="xs" style={{ flex: "1 1 12rem" }}>
        {t("AndroidQrHint")}
      </Text>
    </Group>
  );

  const [firstBlock, secondBlock] = isAndroidPhone ? [openButton, qrCode] : [qrCode, openButton];

  const steps = [
    {
      content: (
        <Stack gap="xs">
          <Text size="sm">{t("AndroidInstallHint")}</Text>
          <Group gap="sm">
            <GooglePlayButton href={GOOGLE_PLAY_URL} />
            <FDroidButton href={F_DROID_URL} />
          </Group>
        </Stack>
      ),
      id: "install-davx5",
    },
    {
      content: (
        <Stack gap="md">
          <Text size="sm">{t("AndroidStepOpen")}</Text>
          {firstBlock}
          {secondBlock}
        </Stack>
      ),
      id: "add-account",
    },
  ];

  return (
    <Stack gap="md">
      <NumberedSteps steps={steps} />
      <Text fw={500} size="sm">
        {t("AndroidManualTitle")}
      </Text>
      <CredentialField label={t("BaseUrlField")} value={credentials.serverUrl} />
      <CredentialField label={t("UsernameLowerField")} value={credentials.username} />
      <CredentialField isSecret label={t("PasswordField")} value={credentials.password} />
      <TabDocsLink docId="bondery.carddav.android" />
    </Stack>
  );
}

function ThunderbirdTab({ credentials }: { credentials: CarddavCredentials }) {
  const t = useSettingsPageTranslations("CardDav");

  const steps = [
    { content: t("ThunderbirdStepAdd"), id: "add-address-book" },
    {
      content: (
        <Stack gap="sm">
          <Text size="sm">{t("StepEnterValues")}</Text>
          <CredentialField label={t("UsernameField")} value={credentials.username} />
          <CredentialField label={t("LocationField")} value={credentials.serverUrl} />
          <CredentialField isSecret label={t("PasswordField")} value={credentials.password} />
        </Stack>
      ),
      id: "enter-values",
    },
  ];

  return (
    <Stack gap="md">
      <NumberedSteps steps={steps} />
      <TabDocsLink docId="bondery.carddav.thunderbird" />
    </Stack>
  );
}

function OtherTab({ credentials }: { credentials: CarddavCredentials }) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <Stack gap="md">
      <Text size="sm">{t("OtherIntro")}</Text>
      <CredentialField label={t("FullUrlField")} value={credentials.serverUrl} />
      <CredentialField label={t("UsernameField")} value={credentials.username} />
      <CredentialField isSecret label={t("PasswordField")} value={credentials.password} />
      <TabDocsLink docId="bondery.carddav.other-apps" />
    </Stack>
  );
}

/**
 * One tab per client, each with its own steps and the field names that client shows.
 * Only the open tab is mounted, so the DAVx⁵ link and QR code are in the page only while
 * the Android tab is open.
 */
export function CardDavPlatformTabs({ credentials }: CardDavPlatformTabsProps) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <PlatformTabs
      items={[
        {
          content: <AppleTab credentials={credentials} variant="iphone_ipad" />,
          label: t("TabIphone"),
          mark: "apple",
          value: "iphone",
        },
        {
          content: <AppleTab credentials={credentials} variant="mac" />,
          label: "Mac",
          mark: "apple",
          value: "mac",
        },
        {
          content: <AndroidTab credentials={credentials} />,
          label: "Android",
          mark: "android",
          value: "android",
        },
        {
          content: <ThunderbirdTab credentials={credentials} />,
          label: "Thunderbird",
          mark: "thunderbird",
          value: "thunderbird",
        },
        {
          content: <OtherTab credentials={credentials} />,
          icon: <IconAddressBook size={14} />,
          label: t("TabOther"),
          value: "other",
        },
      ]}
      osDefault={{
        android: "android",
        ios: "iphone",
        linux: "thunderbird",
        macos: "mac",
        windows: "thunderbird",
      }}
    />
  );
}
