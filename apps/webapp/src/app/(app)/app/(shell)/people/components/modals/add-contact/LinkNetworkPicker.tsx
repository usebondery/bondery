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
import { useSocialsTranslations } from "@/lib/i18n/generated/hooks";
import { LINK_NETWORKS } from "./contactDetails";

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
  /** Networks of the other links. The picker leaves them out. */
  usedNetworks: Set<ContactSocialFieldKey>;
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

/** The network of a link, as an icon. For a username, because a link sets its network itself. */
export function LinkNetworkPicker({
  className,
  disabled,
  onChange,
  usedNetworks,
  value,
}: LinkNetworkPickerProps) {
  const tSocials = useSocialsTranslations();
  const labels = useNetworkLabels();
  const SelectedIcon = NETWORK_ICONS[value];

  return (
    <AdaptiveActionMenu
      actionGroups={[
        LINK_NETWORKS.filter((network) => !usedNetworks.has(network)).map((network) => {
          const Icon = NETWORK_ICONS[network];
          return {
            icon: <Icon size={20} />,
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
        component="button"
        disabled={disabled}
        pointer
        rightSection={<Combobox.Chevron />}
        rightSectionPointerEvents="none"
        size="sm"
        type="button"
      >
        <SelectedIcon aria-hidden size={20} style={{ display: "block" }} />
        <VisuallyHidden>{`${tSocials("Title")}: ${labels[value]}`}</VisuallyHidden>
      </Input>
    </AdaptiveActionMenu>
  );
}
