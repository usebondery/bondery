"use client";

import { detachPromise } from "@bondery/helpers/async";
import { resolveToCanonicalTimezone } from "@bondery/helpers/locale";
import { errorNotificationTemplate, type ListRowAction } from "@bondery/mantine-next";
import type { ContactAddressEntry } from "@bondery/schemas";
import { notifications } from "@mantine/notifications";
import {
  IconBrandGoogle,
  IconBrandWaze,
  IconClock,
  IconCompass,
  IconCopy,
  IconMapPinSearch,
  IconPencil,
  IconStar,
  IconTrash,
} from "@tabler/icons-react";
import Image from "next/image";
import { useState } from "react";
import { useFeature } from "@/hooks/useFeature";
import { fetchTimezoneForCoordinates } from "@/lib/api/geocode";
import { copyWithNotification } from "@/lib/clipboard/copyWithNotification";
import { useCommonTranslations, useContactAddressTranslations } from "@/lib/i18n/generated/hooks";
import { hasValidCoordinates } from "../../utils/contactAddressUtils";

const ICON_SIZE = 16;

interface AddressActionHandlers {
  onDelete: () => void;
  onEdit: () => void;
  onSetLocation: () => void;
  onSetPreferred: () => void;
  onSetTimezone: (timezone: string) => void;
  onShowOnMap: () => void;
}

interface AddressActionOptions extends AddressActionHandlers {
  entry: ContactAddressEntry;
  isBusy: boolean;
  isPreferred: boolean;
}

function openInNewTab(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

function useDetectTimezone(entry: ContactAddressEntry, onDetected: (timezone: string) => void) {
  const t = useContactAddressTranslations();
  const [isDetecting, setIsDetecting] = useState(false);

  const detect = async () => {
    setIsDetecting(true);
    const detected = await fetchTimezoneForCoordinates(
      Number(entry.latitude),
      Number(entry.longitude),
    ).catch(() => null);
    setIsDetecting(false);
    const timezone = detected ? resolveToCanonicalTimezone(detected) : null;
    if (timezone) {
      onDetected(timezone);
      return;
    }
    notifications.show(
      errorNotificationTemplate({ description: "", title: t("SetAsTimezoneError") }),
    );
  };

  return { detect, isDetecting };
}

function useMapsLinks(address: string): ListRowAction[] {
  const t = useContactAddressTranslations();
  const query = encodeURIComponent(address);
  return [
    {
      icon: <IconBrandGoogle size={ICON_SIZE} />,
      key: "google",
      label: t("OpenInGoogleMaps"),
      onClick: () => openInNewTab(`https://www.google.com/maps/search/?api=1&query=${query}`),
    },
    {
      icon: <Image alt="" height={ICON_SIZE} src="/icons/brands/mapy.svg" width={ICON_SIZE} />,
      key: "mapy",
      label: t("OpenInMapy"),
      onClick: () => openInNewTab(`https://mapy.com/en/zakladni?q=${query}`),
    },
    {
      icon: <IconBrandWaze size={ICON_SIZE} />,
      key: "waze",
      label: t("OpenInWaze"),
      onClick: () => openInNewTab(`https://waze.com/ul?q=${query}&navigate=yes`),
    },
  ];
}

/** The three-dot actions of one address, in the groups that the menu and the sheet show. */
function useAddressActionGroups({
  entry,
  isBusy,
  isPreferred,
  onDelete,
  onEdit,
  onSetLocation,
  onSetPreferred,
  onSetTimezone,
  onShowOnMap,
}: AddressActionOptions): ListRowAction[][] {
  const t = useContactAddressTranslations();
  const tCommon = useCommonTranslations();
  const { isAvailable: canLookUpTimezone } = useFeature("address-lookup");
  const timezone = useDetectTimezone(entry, onSetTimezone);
  const mapsLinks = useMapsLinks(entry.value);
  const needsPlace = {
    disabled: isBusy || !hasValidCoordinates(entry.latitude, entry.longitude),
    disabledTooltip: isBusy ? undefined : t("DisabledReasonNoCoordinates"),
  };

  const copy = () =>
    copyWithNotification({
      errorDescription: tCommon("feedback.copyFailedDescription"),
      errorTitle: t("AddressCopyFailedTitle"),
      successTitle: t("AddressCopiedMessage"),
      text: entry.value,
    });

  return [
    [
      {
        disabled: isBusy,
        icon: <IconPencil size={ICON_SIZE} />,
        key: "edit",
        label: t("EditAction"),
        onClick: onEdit,
      },
      {
        icon: <IconCopy size={ICON_SIZE} />,
        key: "copy",
        label: t("CopyAction"),
        onClick: () => detachPromise(copy()),
      },
      {
        ...needsPlace,
        icon: <IconMapPinSearch size={ICON_SIZE} />,
        key: "show",
        label: t("ShowOnMapAction"),
        onClick: onShowOnMap,
      },
    ],
    [
      {
        disabled: isBusy || isPreferred,
        disabledTooltip: isPreferred ? t("DisabledReasonAlreadyPreferred") : undefined,
        icon: <IconStar size={ICON_SIZE} />,
        key: "preferred",
        label: t("SetAsPreferred"),
        onClick: onSetPreferred,
      },
      {
        ...needsPlace,
        icon: <IconCompass size={ICON_SIZE} />,
        key: "location",
        label: t("SetAsLocation"),
        onClick: onSetLocation,
      },
      // A timezone comes from the geocode proxy. Without its key the app cannot fill it, so the
      // action is not offered. The timezone picker of the person stays. See ADR 0038 section 9.
      ...(canLookUpTimezone
        ? [
            {
              ...needsPlace,
              icon: <IconClock size={ICON_SIZE} />,
              key: "timezone",
              label: timezone.isDetecting ? t("DetectingTimezone") : t("SetAsTimezone"),
              loading: timezone.isDetecting,
              onClick: () => detachPromise(timezone.detect()),
            },
          ]
        : []),
    ],
    mapsLinks,
    [
      {
        color: "red",
        disabled: isBusy,
        icon: <IconTrash size={ICON_SIZE} />,
        key: "delete",
        label: t("DeleteAction"),
        onClick: onDelete,
      },
    ],
  ];
}

export type { AddressActionHandlers };
export { useAddressActionGroups };
