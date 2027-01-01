"use client";

import type { ContactSocialFieldKey } from "@bondery/helpers";
import { AdaptiveActionMenu } from "@bondery/mantine-next";
import { Combobox, Input, VisuallyHidden } from "@mantine/core";
import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandLinkedin,
  IconBrandSignal,
  IconBrandWhatsapp,
  IconLink,
  IconWorld,
} from "@tabler/icons-react";
import type { CSSProperties } from "react";
import { CHANNEL_COLORS } from "@/lib/contacts/channelColors";
import { useSocialsTranslations } from "@/lib/i18n/generated/hooks";
import classes from "./addContact.module.css";
import { LINK_NETWORKS } from "./contactDetails";

const styles = { networkButton: classes["networkButton"] ?? "" };

const NETWORK_ICONS = {
  facebook: IconBrandFacebook,
  instagram: IconBrandInstagram,
  linkedin: IconBrandLinkedin,
  signal: IconBrandSignal,
  website: IconWorld,
  whatsapp: IconBrandWhatsapp,
} as const satisfies Record<ContactSocialFieldKey, typeof IconWorld>;

interface LinkNetworkPickerProps {
  className?: string;
  disabled?: boolean;
  onChange: (network: ContactSocialFieldKey) => void;
  value: ContactSocialFieldKey;
}

/** Translated names of the networks. */
function useNetworkLabels(): Record<ContactSocialFieldKey, string> {
  const t = useSocialsTranslations();
  return {
    facebook: t("FieldFacebook"),
    instagram: t("FieldInstagram"),
    linkedin: t("FieldLinkedin"),
    signal: t("FieldSignal"),
    website: t("FieldWebsite"),
    whatsapp: t("FieldWhatsapp"),
  };
}

/** The same two colors as the light channel buttons on a person page. */
function networkColors(network: ContactSocialFieldKey) {
  const color = CHANNEL_COLORS[network];
  return {
    background: `var(--mantine-color-${color}-light)`,
    icon: `var(--mantine-color-${color}-light-color)`,
  };
}

/** The network of a link, as an icon in the color of that network. For a username, because a link sets its network itself. */
export function LinkNetworkPicker({
  className,
  disabled,
  onChange,
  value,
}: LinkNetworkPickerProps) {
  const tSocials = useSocialsTranslations();
  const labels = useNetworkLabels();
  const SelectedIcon = NETWORK_ICONS[value];
  const selectedColors = networkColors(value);

  return (
    <AdaptiveActionMenu
      actionGroups={[
        LINK_NETWORKS.map((network) => {
          const Icon = NETWORK_ICONS[network];
          return {
            icon: <Icon color={networkColors(network).icon} size={20} />,
            key: network,
            label: labels[network],
            onClick: () => onChange(network),
          };
        }),
      ]}
      sheetIcon={<IconLink size={20} stroke={1.5} />}
      sheetTitle={tSocials("Title")}
    >
      <Input
        className={className}
        classNames={{ input: styles.networkButton }}
        component="button"
        disabled={disabled}
        pointer
        rightSection={<Combobox.Chevron color="var(--network-color)" />}
        rightSectionPointerEvents="none"
        size="sm"
        style={
          {
            "--network-background": selectedColors.background,
            "--network-color": selectedColors.icon,
          } as CSSProperties
        }
        type="button"
      >
        <SelectedIcon aria-hidden size={20} style={{ display: "block" }} />
        <VisuallyHidden>{`${tSocials("Title")}: ${labels[value]}`}</VisuallyHidden>
      </Input>
    </AdaptiveActionMenu>
  );
}
