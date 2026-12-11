import { formatLocalCalendarDate } from "@bondery/helpers/date";
import type { Metadata } from "next";
import { getKeepInTouchTranslations } from "@/lib/i18n/generated/hooks.server";
import { staticPageTitle } from "@/lib/metadata/pageTitles";
import { KeepInTouchLoader } from "./KeepInTouchLoader";

function defaultEndDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return formatLocalCalendarDate(d);
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getKeepInTouchTranslations();
  return staticPageTitle(t("Title"));
}

export default async function KeepInTouchPage({
  searchParams,
}: {
  searchParams: Promise<{ endDate?: string }>;
}) {
  const { endDate: endDateParam } = await searchParams;
  const endDate = endDateParam ?? defaultEndDate();

  return <KeepInTouchLoader endDate={endDate} key={endDate} />;
}
