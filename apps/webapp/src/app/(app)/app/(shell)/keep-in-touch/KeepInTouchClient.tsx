"use client";

import {
  formatLocalCalendarDate,
  isLocalCalendarDate,
  localCalendarDayEnd,
} from "@bondery/helpers/date";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { ButtonLink, errorNotificationTemplate } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import { SegmentedControl, Stack, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconClock, IconHeartHandshake } from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import { PageHeader } from "@/components/shell/PageHeader";
import { useCommonTranslations, useKeepInTouchTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { routeWithQuery } from "@/lib/navigation/route/query";
import { usePatchContactMutation } from "@/lib/query/hooks/useContactMutations";
import { useKeepInTouchQuery } from "@/lib/query/hooks/useKeepInTouch";
import { KeepInTouchCard } from "./components/KeepInTouchCard";
import cardClasses from "./components/KeepInTouchCard.module.css";
import { computeDaysUntilDue, computeNextDueDate } from "./utils/keepInTouchConfig";

interface KeepInTouchClientProps {
  endDate: string;
}

const WINDOW_OPTIONS = [
  { labelKey: "WindowNext7", value: "7" },
  { labelKey: "WindowNext30", value: "30" },
  { labelKey: "WindowNext90", value: "90" },
] as const;

function computeEndDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalCalendarDate(d);
}

function endDateToWindowValue(endDate: string): "7" | "30" | "90" {
  if (!isLocalCalendarDate(endDate)) {
    return "30";
  }
  const now = new Date();
  const end = localCalendarDayEnd(endDate);
  const diffDays = Math.round((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 7) {
    return "7";
  }
  if (diffDays <= 30) {
    return "30";
  }
  return "90";
}

export function KeepInTouchClient({ endDate }: KeepInTouchClientProps) {
  const t = useKeepInTouchTranslations();
  const tCommon = useCommonTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const patchContact = usePatchContactMutation();

  const activeWindow = endDateToWindowValue(endDate);

  const handleWindowChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("endDate", computeEndDate(Number.parseInt(value, 10)));
    router.replace(routeWithQuery(pathname, params));
  };

  const { data: keepInTouchData } = useKeepInTouchQuery();

  const contacts = (() => {
    const all = keepInTouchData?.contacts;
    if (!all) {
      return;
    }
    const dueContacts: Array<Contact & { daysUntilDue: number }> = [];
    for (const c of all) {
      const nextDue = computeNextDueDate(c.lastInteraction, c.keepFrequencyDays);
      if (
        nextDue &&
        nextDue > new Date() &&
        isLocalCalendarDate(endDate) &&
        nextDue > localCalendarDayEnd(endDate)
      ) {
        continue;
      }
      dueContacts.push({
        ...c,
        daysUntilDue: computeDaysUntilDue(c.lastInteraction, c.keepFrequencyDays),
      });
    }
    dueContacts.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
    return dueContacts;
  })();

  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set());

  const markLoading = (id: string, loading: boolean) => {
    setLoadingIds((prev) => {
      const next = new Set(prev);
      if (loading) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const handleMarkComplete = async (contactId: string) => {
    if (loadingIds.has(contactId)) {
      return;
    }
    markLoading(contactId, true);

    try {
      await patchContact.mutateAsync({
        id: contactId,
        patch: { lastInteraction: new Date().toISOString() },
      });
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: t("MarkCompleteFailed"),
          title: t("CouldNotMarkComplete"),
        }),
      );
    } finally {
      markLoading(contactId, false);
    }
  };

  const handleSaveKeepFrequency = async (contactId: string, value: string | null) => {
    if (loadingIds.has(contactId)) {
      return;
    }
    markLoading(contactId, true);
    const keepFrequencyDays = value && value !== "none" ? Number.parseInt(value, 10) : null;

    try {
      await patchContact.mutateAsync({ id: contactId, patch: { keepFrequencyDays } });
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: tCommon("feedback.tryAgain"),
          title: t("CouldNotUpdateFrequency"),
        }),
      );
    } finally {
      markLoading(contactId, false);
    }
  };

  const windowPicker = (
    <SegmentedControl
      data={WINDOW_OPTIONS.map((o) => ({ label: t(o.labelKey), value: o.value }))}
      onChange={handleWindowChange}
      size="xs"
      value={activeWindow}
    />
  );

  if (!contacts) {
    return null;
  }

  // Empty state
  if (contacts.length === 0) {
    return (
      <Stack
        gap="xl"
        pb={{ base: "5.5rem", sm: "md" }}
        pt={{ base: 0, sm: "md" }}
        px={{ base: 0, sm: "md" }}
      >
        <PageHeader
          controls={windowPicker}
          helpDoc="concepts.reminders"
          helpLabel={t("Description")}
          icon={IconHeartHandshake}
          title={t("Title")}
        />
        <Stack align="center" gap="md" py="xl">
          <IconClock color="var(--mantine-color-dimmed)" size={48} stroke={1.2} />
          <Title order={4}>{t("EmptyTitle")}</Title>
          <Text c="dimmed" maw={400} ta="center">
            {t("EmptyDescription")}
          </Text>
          <ButtonLink href={routeAssert(WEBAPP_ROUTES.PEOPLE)} variant="light">
            {t("GoToPeople")}
          </ButtonLink>
        </Stack>
      </Stack>
    );
  }

  return (
    <Stack
      gap="xl"
      pb={{ base: "5.5rem", sm: "md" }}
      pt={{ base: 0, sm: "md" }}
      px={{ base: 0, sm: "md" }}
    >
      <PageHeader
        controls={windowPicker}
        helpDoc="concepts.reminders"
        helpLabel={t("Description")}
        icon={IconHeartHandshake}
        title={t("Title")}
      />

      <div className={cardClasses["list"]}>
        {contacts.map((contact) => (
          <KeepInTouchCard
            contact={contact}
            key={contact.id}
            loading={loadingIds.has(contact.id)}
            onFrequencyChange={(value) => handleSaveKeepFrequency(contact.id, value)}
            onLogInteraction={() =>
              openNewActivityModal({
                contacts: keepInTouchData?.contacts ?? [],
                initialParticipantIds: [contact.id],
              })
            }
            onMarkDone={() => handleMarkComplete(contact.id)}
          />
        ))}
      </div>
    </Stack>
  );
}
