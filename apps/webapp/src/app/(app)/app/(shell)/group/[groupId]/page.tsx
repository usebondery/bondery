import { isValidUuid } from "@bondery/helpers/ids";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getGroupDetailServer } from "@/lib/api/domains/server/groups";
import { isNotFoundApiError } from "@/lib/api/isNotFoundApiError";
import { getGroupsPageTranslations } from "@/lib/i18n/generated/hooks.server";
import { entityPageTitle } from "@/lib/metadata/pageTitles";
import { parseContactsListParams } from "@/lib/query/contactsListParams";
import { GroupLoader } from "./GroupLoader";

const getGroupForPage = cache(getGroupDetailServer);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ groupId: string }>;
}): Promise<Metadata> {
  const { groupId } = await params;
  try {
    const group = await getGroupForPage(groupId);
    return entityPageTitle(group.label);
  } catch {
    const t = await getGroupsPageTranslations();
    return entityPageTitle(t("FallbackTitle"));
  }
}

export default async function GroupDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ search?: string; sort?: string }>;
}) {
  const [{ groupId }, { search, sort }] = await Promise.all([params, searchParams]);
  const filter = parseContactsListParams({ search, sort });

  if (!isValidUuid(groupId)) {
    notFound();
  }

  try {
    await getGroupForPage(groupId);
  } catch (error) {
    if (isNotFoundApiError(error)) {
      notFound();
    }
    throw error;
  }

  return <GroupLoader filter={filter} groupId={groupId} />;
}
