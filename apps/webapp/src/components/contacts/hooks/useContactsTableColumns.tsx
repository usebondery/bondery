"use client";

import { abbreviateLocationCountry } from "@bondery/helpers";
import { type DataColumnConfig, PersonAvatar, PersonChip } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import { Stack, Text, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";
import type { ColumnKey } from "@/lib/contacts/table-types";
import { useCommonTranslations, useContactsTableTranslations } from "@/lib/i18n/generated/hooks";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { ContactSocialIcons } from "../ContactSocialIcons";
import type { ColumnConfig } from "../contacts-table-types";
import {
  formatPhoneForDisplay,
  getPreferredEmail,
  getPreferredPhone,
} from "../utils/contacts-table-channel-helpers";
import { formatLastInteractionCell } from "../utils/formatLastInteractionCell";

interface UseContactsTableColumnsParams {
  disableNameLink?: boolean;
  formatDate: (date: Date) => string;
  renderLocationCell?: (contact: Contact) => ReactNode;
  sourceColumns: ColumnConfig[];
}

export function useContactsTableColumns({
  sourceColumns,
  disableNameLink,
  formatDate,
  renderLocationCell,
}: UseContactsTableColumnsParams): DataColumnConfig<Contact>[] {
  const t = useContactsTableTranslations();
  const tCommon = useCommonTranslations();

  return sourceColumns.map((column) => ({
    fixed: column.fixed,
    hideHeader: column.hideHeader ?? column.key === "name",
    icon: column.icon,
    key: column.key,
    label: column.label,
    minWidthClass: column.key === "name" ? "min-w-60" : "min-w-24",
    render: (contact: Contact) => {
      switch (column.key) {
        case "name":
          return (
            <PersonChip
              isClickable={!disableNameLink}
              person={{
                avatar: contact.avatar,
                firstName: contact.firstName,
                id: contact.id,
                lastName: contact.lastName,
                middleName: contact.middleName,
              }}
              size="md"
            />
          );
        case "headline": {
          const headlineValue = nonEmpty(contact.headline) ?? "-";
          return (
            <Tooltip label={headlineValue}>
              <Text lineClamp={1} size="sm">
                {headlineValue}
              </Text>
            </Tooltip>
          );
        }
        case "location": {
          if (renderLocationCell) {
            return renderLocationCell(contact);
          }
          const locationValue = nonEmpty(contact.location) ?? "-";
          const shortLocation = contact.location
            ? abbreviateLocationCountry(contact.location)
            : "-";
          return (
            <Tooltip label={locationValue}>
              <Text lineClamp={1} size="sm">
                {shortLocation}
              </Text>
            </Tooltip>
          );
        }
        case "lastInteraction": {
          const cell = formatLastInteractionCell(
            contact.lastInteraction,
            formatDate,
            tCommon("dates.never"),
          );
          if (cell.dimmed) {
            return (
              <Text c="dimmed" size="sm">
                {cell.text}
              </Text>
            );
          }
          return cell.text;
        }
        case "social":
          return <ContactSocialIcons contact={contact} />;
        case "phone": {
          const phones = Array.isArray(contact.phones) ? contact.phones : [];
          const preferred = getPreferredPhone(contact.phones);
          if (!preferred) {
            return "-";
          }
          const phoneDisplay = formatPhoneForDisplay(preferred.prefix || "", preferred.value);
          const otherPhoneCount = phones.length - 1;
          return (
            <Tooltip label={phoneDisplay}>
              <Stack gap={0}>
                <Text lineClamp={1} size="sm">
                  {phoneDisplay || "-"}
                </Text>
                {otherPhoneCount > 0 && (
                  <Text c="dimmed" size="xs">
                    +{t("OtherPhones", { count: otherPhoneCount })}
                  </Text>
                )}
              </Stack>
            </Tooltip>
          );
        }
        case "email": {
          const emails = Array.isArray(contact.emails) ? contact.emails : [];
          const preferred = getPreferredEmail(contact.emails);
          if (!preferred) {
            return "-";
          }
          const otherEmailCount = emails.length - 1;
          return (
            <Tooltip label={preferred.value}>
              <Stack gap={0}>
                <Text lineClamp={1} size="sm">
                  {preferred.value || "-"}
                </Text>
                {otherEmailCount > 0 && (
                  <Text c="dimmed" size="xs">
                    +{t("OtherEmails", { count: otherEmailCount })}
                  </Text>
                )}
              </Stack>
            </Tooltip>
          );
        }
        case "avatar":
          return (
            <PersonAvatar
              person={{
                avatar: contact.avatar,
                firstName: contact.firstName,
                id: contact.id,
                lastName: contact.lastName,
              }}
              size={32}
            />
          );
        default:
          return null;
      }
    },
    visible: column.visible,
  }));
}

export function normalizeVisibleColumns(
  visibleColumnsProp: ColumnKey[] | ColumnConfig[],
  columnDefinitions: Record<ColumnKey, { icon: ReactNode; label: string }>,
): ColumnConfig[] {
  if (!Array.isArray(visibleColumnsProp)) {
    return [];
  }

  if (visibleColumnsProp[0] && typeof visibleColumnsProp[0] === "string") {
    return (visibleColumnsProp as ColumnKey[]).map((key) => ({
      fixed: key === "name",
      hideHeader: key === "name",
      icon: columnDefinitions[key].icon,
      key,
      label: columnDefinitions[key].label,
      visible: true,
    }));
  }

  return visibleColumnsProp as ColumnConfig[];
}
