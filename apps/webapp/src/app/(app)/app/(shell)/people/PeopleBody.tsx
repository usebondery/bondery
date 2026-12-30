"use client";

import { parseTagIdsQueryParam, TAG_IDS_QUERY_PARAM } from "@bondery/helpers/globals/webapp-query";
import { IconFileImport, IconUserPlus } from "@tabler/icons-react";
import { useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/shell/message/EmptyState";
import { useRunCommand } from "@/lib/commands";
import { useEmptyPageTranslations, usePeoplePageTranslations } from "@/lib/i18n/generated/hooks";
import { routeSettings } from "@/lib/navigation/route/settings";
import { parseContactsListParams } from "@/lib/query/contactsListParams";
import { useContactsInfiniteQuery } from "@/lib/query/hooks/useContacts";
import { PeopleClient } from "./PeopleClient";

interface PeopleBodyProps {
  savedColumnVisibility?: { key: string; visible: boolean }[];
}

/** The people table, or the first step for an account without people. */
export function PeopleBody({ savedColumnVisibility }: PeopleBodyProps) {
  const t = usePeoplePageTranslations();
  const tEmpty = useEmptyPageTranslations();
  const run = useRunCommand();
  const searchParams = useSearchParams();
  const listFilter = parseContactsListParams({
    search: searchParams.get("search") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
    tagIds: parseTagIdsQueryParam(searchParams.getAll(TAG_IDS_QUERY_PARAM)),
  });
  const { data } = useContactsInfiniteQuery(listFilter);
  const hasFilter = Boolean(listFilter.search) || (listFilter.tagIds?.length ?? 0) > 0;

  if (!hasFilter && data?.pages[0]?.pagination.totalCount === 0) {
    return (
      <EmptyState
        action={{
          href: routeSettings("sources"),
          icon: IconFileImport,
          label: t("ImportContacts"),
        }}
        art="people"
        secondaryAction={{
          icon: IconUserPlus,
          label: t("AddPerson"),
          onClick: () => run("add-person"),
        }}
        text={tEmpty("PeopleText")}
        title={tEmpty("PeopleTitle")}
      />
    );
  }

  return <PeopleClient savedColumnVisibility={savedColumnVisibility} />;
}
