"use client";

import { docHref } from "@bondery/helpers";
import {
  AnchorLink,
  CopyableInput,
  errorNotificationTemplate,
  FDroidButton,
  GooglePlayButton,
  hrefAssert,
  NumberedSteps,
  PlatformTabs,
} from "@bondery/mantine-next";
import type { CarddavCredentials } from "@bondery/schemas";
import { Box, Button, Group, Stack, Text } from "@mantine/core";
import { useOs } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconAddressBook,
  IconDownload,
  IconExternalLink,
  IconLink,
  IconLock,
  IconQuestionMark,
  IconUser,
} from "@tabler/icons-react";
import type { ReactElement } from "react";
import { captureEvent } from "@/lib/analytics/client";
import { buildDavx5Link } from "@/lib/carddav/davx5Link";
import { buildMobileconfig, downloadMobileconfig } from "@/lib/carddav/mobileconfig";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=at.bitfire.davdroid";
const F_DROID_URL = "https://f-droid.org/packages/at.bitfire.davdroid/";

type AppleVariant = "iphone_ipad" | "mac";

interface CardDavPlatformTabsProps {
  credentials: CarddavCredentials;
  /** Cap the tabs block and scroll only the panel area, leaving the tab list fixed. */
  maxHeight?: string | number;
}

type CredentialKind = "password" | "url" | "username";

const CREDENTIAL_ICONS: Record<CredentialKind, ReactElement> = {
  password: <IconLock size={16} />,
  url: <IconLink size={16} />,
  username: <IconUser size={16} />,
};

/**
 * A copyable value. The label is the field name the client shows, and `kind` picks the icon at
 * the left end. The username says that it is the Bondery user ID, because a reader does not
 * expect an ID where a name belongs. The password says that it is shown only once.
 */
function CredentialField({
  kind,
  label,
  value,
}: {
  kind: CredentialKind;
  label: string;
  value: string;
}) {
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const t = useSettingsPageTranslations("CardDav");
  const tCommon = useCommonTranslations();
  const descriptions: Partial<Record<CredentialKind, string>> = {
    password: t("PasswordDescription"),
    username: t("UsernameDescription"),
  };

  return (
    <CopyableInput
      copiedLabel={tApiKeys("CopiedButton")}
      copyFailedLabel={tCommon("feedback.couldNotCopy")}
      copyLabel={tApiKeys("CopyButton")}
      description={descriptions[kind]}
      hideLabel={t("HideLabel")}
      isMonospace
      isSecret={kind === "password"}
      label={label}
      leftSection={CREDENTIAL_ICONS[kind]}
      showLabel={t("ShowLabel")}
      value={value}
    />
  );
}

function TabDocsLink({ docId }: { docId: Parameters<typeof docHref>[0] }) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <Text size="sm">
      {t("MoreQuestions")}{" "}
      <AnchorLink href={hrefAssert(docHref(docId))} inherit target="_blank">
        {t("LearnMoreTab")}
      </AnchorLink>
    </Text>
  );
}

/** The closing step of every tab: "More questions?", with a question mark instead of a number. */
function docsStep(docId: Parameters<typeof docHref>[0]) {
  return {
    content: <TabDocsLink docId={docId} />,
    id: "docs",
    indicator: <IconQuestionMark size={16} />,
  };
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
          <CredentialField kind="url" label={t("ServerField")} value={host} />
          <CredentialField
            kind="username"
            label={t("UserNameField")}
            value={credentials.username}
          />
          <CredentialField
            kind="password"
            label={t("PasswordField")}
            value={credentials.password}
          />
        </Stack>
      ),
      id: "enter-values",
    },
    docsStep(isIphone ? "bondery.carddav.iphone-ipad" : "bondery.carddav.mac"),
  ];

  return (
    <Stack gap="md">
      <NumberedSteps steps={profileSteps} />
      <Text fw={500} size="sm">
        {t("ManualTitle")}
      </Text>
      <NumberedSteps steps={manualSteps} />
    </Stack>
  );
}

function AndroidTab({ credentials }: { credentials: CarddavCredentials }) {
  const t = useSettingsPageTranslations("CardDav");
  const os = useOs();
  // The link holds the password. It exists only while this tab is open: PlatformTabs
  // renders one panel at a time, and the whole step is gone once the reveal ends.
  const link = buildDavx5Link(credentials);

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
        <Stack gap="sm">
          <Text size="sm">{t("AndroidStepOpen")}</Text>
          <Box>
            <Button
              component="a"
              href={link}
              leftSection={<IconExternalLink size={16} />}
              variant={os === "android" ? "filled" : "default"}
            >
              {t("OpenInDavx5Button")}
            </Button>
          </Box>
          <Text fw={500} size="sm">
            {t("AndroidManualTitle")}
          </Text>
          <CredentialField kind="url" label={t("BaseUrlField")} value={credentials.serverUrl} />
          <CredentialField
            kind="username"
            label={t("UsernameLowerField")}
            value={credentials.username}
          />
          <CredentialField
            kind="password"
            label={t("PasswordField")}
            value={credentials.password}
          />
        </Stack>
      ),
      id: "add-account",
    },
    docsStep("bondery.carddav.android"),
  ];

  return <NumberedSteps steps={steps} />;
}

function ThunderbirdTab({ credentials }: { credentials: CarddavCredentials }) {
  const t = useSettingsPageTranslations("CardDav");

  const steps = [
    { content: t("ThunderbirdStepAdd"), id: "add-address-book" },
    {
      content: (
        <Stack gap="sm">
          <Text size="sm">{t("StepEnterValues")}</Text>
          <CredentialField
            kind="username"
            label={t("UsernameField")}
            value={credentials.username}
          />
          <CredentialField kind="url" label={t("UrlHostnameField")} value={credentials.serverUrl} />
          <CredentialField
            kind="password"
            label={t("PasswordField")}
            value={credentials.password}
          />
        </Stack>
      ),
      id: "enter-values",
    },
    docsStep("bondery.carddav.thunderbird"),
  ];

  return <NumberedSteps steps={steps} />;
}

function OtherTab({ credentials }: { credentials: CarddavCredentials }) {
  const t = useSettingsPageTranslations("CardDav");

  const steps = [
    {
      content: (
        <Stack gap="sm">
          <Text size="sm">{t("OtherIntro")}</Text>
          <CredentialField kind="url" label={t("FullUrlField")} value={credentials.serverUrl} />
          <CredentialField
            kind="username"
            label={t("UsernameField")}
            value={credentials.username}
          />
          <CredentialField
            kind="password"
            label={t("PasswordField")}
            value={credentials.password}
          />
        </Stack>
      ),
      id: "enter-values",
    },
    docsStep("bondery.carddav.other-apps"),
  ];

  return <NumberedSteps steps={steps} />;
}

/**
 * One tab per client, each with its own steps and the field names that client shows.
 * Only the open tab is mounted, so the DAVx⁵ link is in the page only while the Android tab is open.
 */
export function CardDavPlatformTabs({ credentials, maxHeight }: CardDavPlatformTabsProps) {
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
      maxHeight={maxHeight}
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
