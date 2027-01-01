"use client";

import { RowActionsMenu } from "@bondery/mantine-next";
import type { ContactAddressEntry } from "@bondery/schemas";
import { Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconStarFilled } from "@tabler/icons-react";
import { cn } from "cn";
import { useContactAddressTranslations } from "@/lib/i18n/generated/hooks";
import { hasValidCoordinates } from "../../utils/contactAddressUtils";
import classes from "./PersonFacts.module.css";
import { type AddressActionHandlers, useAddressActionGroups } from "./useAddressActionGroups";
import { useAddressTypeOptions } from "./useAddressTypeOptions";

interface AddressRowProps {
  entry: ContactAddressEntry;
  handlers: AddressActionHandlers;
  isBusy: boolean;
  /** The first address. It is the one that the app uses when it needs only one. */
  isPreferred: boolean;
  /** Marks the preferred address. A single address needs no mark. */
  showsPreferred: boolean;
}

/** One address. The row moves the map to it. An address without a place opens the form instead. */
export function AddressRow({
  entry,
  handlers,
  isBusy,
  isPreferred,
  showsPreferred,
}: AddressRowProps) {
  const t = useContactAddressTranslations();
  const type = useAddressTypeOptions().find((option) => option.value === entry.type);
  const actionGroups = useAddressActionGroups({ entry, isBusy, isPreferred, ...handlers });
  const isOnMap = hasValidCoordinates(entry.latitude, entry.longitude);
  const country = entry.addressCountryCode?.toLowerCase();
  const flagClass = country ? `fi-${country}` : null;

  return (
    <div className={classes["row"]}>
      <UnstyledButton
        aria-haspopup={isOnMap ? undefined : "dialog"}
        className={classes["open"]}
        disabled={isBusy}
        onClick={isOnMap ? handlers.onShowOnMap : handlers.onEdit}
      >
        <span aria-hidden className={classes["emoji"]}>
          {type?.icon}
        </span>
        <span className={classes["main"]}>
          <Text c="var(--mantine-color-text)" className={classes["line"]} component="span" fw={500}>
            {type?.label}
            {isPreferred && showsPreferred ? (
              <Tooltip label={t("DisabledReasonAlreadyPreferred")}>
                <IconStarFilled
                  aria-label={t("DisabledReasonAlreadyPreferred")}
                  color="var(--mantine-color-yellow-6)"
                  role="img"
                  size={14}
                />
              </Tooltip>
            ) : null}
          </Text>
          <Text className={classes["place"]} component="span" size="sm">
            {flagClass ? (
              <span aria-hidden className={cn("fi", flagClass, classes["flag"])} />
            ) : null}
            {entry.value}
          </Text>
        </span>
      </UnstyledButton>
      <RowActionsMenu
        actionGroups={actionGroups}
        label={`${t("ActionsLabel")}: ${entry.value}`}
        sheetIcon={type?.icon}
        title={type?.label ?? entry.value}
      />
    </div>
  );
}
