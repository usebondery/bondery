"use client";

import { PWA_APP_NAME } from "@bondery/helpers";
import { detachPromise } from "@bondery/helpers/async";
import { informationNotificationTemplate, ModalFooter, NumberedSteps } from "@bondery/mantine-next";
import { Group, Paper, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import {
  type Icon,
  IconCircleCheck,
  IconDeviceDesktopDown,
  IconDeviceMobileDown,
  IconDotsVertical,
  IconShare2,
  IconSquarePlus,
} from "@tabler/icons-react";
import { useInstallPlatform } from "@/hooks/useInstallPlatform";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { hasInstallButton, type InstallPlatform } from "@/lib/pwa/installPlatform";
import { PwaInstallAnimation } from "../import/PwaInstallAnimation";
import { PwaPhoneInstallAnimation } from "../import/PwaPhoneInstallAnimation";

function Benefits({ items }: { items: string[] }) {
  return (
    <Paper p="md" radius="md" withBorder>
      <Stack gap="sm">
        {items.map((item) => (
          <Group align="flex-start" gap="sm" key={item} wrap="nowrap">
            <IconCircleCheck
              size={18}
              style={{ color: "var(--mantine-color-grape-6)", flexShrink: 0, marginTop: 1 }}
            />
            <Text size="sm">{item}</Text>
          </Group>
        ))}
      </Stack>
    </Paper>
  );
}

/** A step beside the symbol that the reader looks for in the browser. */
function StepWithSymbol({ symbol: SymbolIcon, text }: { symbol: Icon; text: string }) {
  return (
    <Group align="flex-start" gap="sm" justify="space-between" wrap="nowrap">
      <Text size="sm">{text}</Text>
      <SymbolIcon
        aria-hidden
        size={20}
        stroke={1.75}
        style={{ color: "var(--mantine-color-grape-6)", flexShrink: 0 }}
      />
    </Group>
  );
}

function PhoneSteps({ platform }: { platform: Exclude<InstallPlatform, "desktop"> }) {
  const t = useSettingsPageTranslations("Integration.PwaInstallModal");
  const steps =
    platform === "ios"
      ? [
          {
            content: <StepWithSymbol symbol={IconShare2} text={t("IosStepShare")} />,
            id: "share",
          },
          { content: <StepWithSymbol symbol={IconSquarePlus} text={t("IosStepAdd")} />, id: "add" },
          { content: t("IosStepConfirm"), id: "confirm" },
        ]
      : [
          {
            content: <StepWithSymbol symbol={IconDotsVertical} text={t("AndroidStepMenu")} />,
            id: "menu",
          },
          { content: t("AndroidStepInstall"), id: "install" },
        ];

  return <NumberedSteps color="grape" steps={steps} />;
}

export function PwaInstallModal({ modalId }: { modalId: string }) {
  const t = useSettingsPageTranslations("Integration.PwaInstallModal");
  const tIntegration = useSettingsPageTranslations("Integration");
  const platform = useInstallPlatform();
  const { hasPrompt, install, supportsPrompt } = usePWAInstall();
  const isDesktop = platform === "desktop";
  const hasButton = hasInstallButton({ hasPrompt, platform, supportsPrompt });
  const actionLabel = isDesktop ? t("InstallButton") : tIntegration("InstallAction");
  const closeModal = () => modals.close(modalId);

  const handleInstall = async () => {
    const prompted = await install();
    if (prompted) {
      closeModal();
      return;
    }

    notifications.show(
      informationNotificationTemplate({
        description: t("MenuInstallHint", { appName: PWA_APP_NAME }),
        title: t("MenuInstallHintTitle"),
      }),
    );
  };

  const benefits = isDesktop
    ? [t("IntroDescription1"), t("IntroDescription2"), t("IntroDescription3")]
    : [t("PhoneDescription1"), t("PhoneDescription2")];

  return (
    <Stack gap="md">
      <Stack align="center" gap="sm">
        {isDesktop ? <PwaInstallAnimation /> : <PwaPhoneInstallAnimation platform={platform} />}
        <Text fw={600} size="lg" ta="center">
          {isDesktop ? t("IntroTitle") : t("PhoneTitle")}
        </Text>
      </Stack>

      {isDesktop || hasButton ? <Benefits items={benefits} /> : <PhoneSteps platform={platform} />}

      {isDesktop && !supportsPrompt ? (
        <Text c="dimmed" size="sm" ta="center">
          {t("NotSupportedHint")}
        </Text>
      ) : null}

      <ModalFooter
        actionColor="grape"
        actionLabel={hasButton ? actionLabel : undefined}
        actionRightSection={
          isDesktop ? <IconDeviceDesktopDown size={16} /> : <IconDeviceMobileDown size={16} />
        }
        cancelLabel={t("Close")}
        onAction={() => {
          detachPromise(handleInstall());
        }}
        onCancel={closeModal}
      />
    </Stack>
  );
}
