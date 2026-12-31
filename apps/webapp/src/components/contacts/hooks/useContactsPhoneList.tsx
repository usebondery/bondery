"use client";

import { abbreviateLocationCountry } from "@bondery/helpers";
import { formatContactName } from "@bondery/helpers/contact";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { PersonAvatar, type PhoneListOptions } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import { useState } from "react";
import type { SortOrder } from "@/lib/contacts/table-types";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { phoneListHeading } from "../utils/phoneListHeading";

const AVATAR_SIZE = 44;

interface UseContactsPhoneListParams {
  /** Search results come in order of relevance, so they have no headings. */
  isSearching: boolean;
  renderEmptyState?: PhoneListOptions<Contact>["renderEmptyState"];
  sort: SortOrder;
}

/** The date that sorts the list, or null when a name does. */
function sortedDate(contact: Contact, sort: SortOrder): string | null | undefined {
  if (sort === "interactionAsc" || sort === "interactionDesc") {
    return contact.lastInteraction;
  }
  if (sort === "createdAtAsc" || sort === "createdAtDesc") {
    return contact.createdAt;
  }
  return null;
}

/** What a person shows in the phone list of a `DataTable`. */
export function useContactsPhoneList({
  isSearching,
  renderEmptyState,
  sort,
}: UseContactsPhoneListParams): PhoneListOptions<Contact> {
  const t = useCommonTranslations();
  const formatter = useDateFormatter();
  const [now] = useState(() => new Date());

  return {
    getDetail: (contact) =>
      nonEmpty(contact.headline) ??
      (contact.location ? abbreviateLocationCountry(contact.location) : null),
    getEnd: (contact) => {
      const date = sortedDate(contact, sort);
      return date ? formatter.formatDate(new Date(date), "short") : null;
    },
    getGroupLabel: isSearching
      ? undefined
      : (contact) =>
          phoneListHeading(contact, {
            formatMonth: (date) => formatter.formatDateField(date, "monthLong"),
            formatYear: (date) => formatter.formatDateField(date, "yearNumeric"),
            locale: formatter.ctx.locale,
            neverLabel: t("dates.never"),
            now,
            sort,
          }),
    getHref: (contact) => `${WEBAPP_ROUTES.PERSON}/${contact.id}`,
    getTitle: formatContactName,
    labels: { done: t("actions.done"), select: t("actions.select") },
    renderAvatar: (contact) => <PersonAvatar person={contact} size={AVATAR_SIZE} />,
    renderEmptyState,
  };
}
