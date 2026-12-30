"use client";

import { detachPromise } from "@bondery/helpers/async";
import { formatCalendarDateInTimeZone } from "@bondery/helpers/date";
import { generateId } from "@bondery/helpers/ids";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import {
  CONTACT_LIMITS,
  firstZodErrorMessage,
  type ImportantDate,
  replaceImportantDatesSchema,
} from "@bondery/schemas";
import { Paper } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useUserLocale } from "@/components/shell/localeProvider";
import { useContactImportantDatesTranslations } from "@/lib/i18n/generated/hooks";
import { type ImportantDateFormValues, sortByNextOccurrence } from "../../utils/importantDateUtils";
import { ImportantDateRow } from "./ImportantDateRow";
import { openImportantDateModal } from "./openImportantDateModal";
import classes from "./PersonFacts.module.css";
import { PersonFactsSection } from "./PersonFactsSection";

interface ContactImportantDatesSectionProps {
  dates: ImportantDate[];
  onDatesChange: (dates: ImportantDate[]) => void;
  /** Saves the whole list. Gives `false` after a failure, which it reports itself. */
  onSave: (dates: ImportantDate[]) => Promise<boolean>;
  personFirstName: string;
  savingField: string | null;
}

/** A new date as the page shows it until the API sends the stored one. */
function createImportantDate(values: ImportantDateFormValues): ImportantDate {
  const now = new Date().toISOString();
  return {
    ...values,
    createdAt: now,
    id: generateId(),
    notifyOn: null,
    personId: "",
    updatedAt: now,
    userId: "",
  };
}

export function ContactImportantDatesSection({
  dates,
  personFirstName,
  savingField,
  onDatesChange,
  onSave,
}: ContactImportantDatesSectionProps) {
  const t = useContactImportantDatesTranslations();
  const { timezone } = useUserLocale();
  const isBusy = savingField === "importantDates";
  const upcomingDates = sortByNextOccurrence(
    dates,
    formatCalendarDateInTimeZone(new Date(), timezone),
  );

  const saveDates = async (nextDates: ImportantDate[]): Promise<boolean> => {
    const parsed = replaceImportantDatesSchema.safeParse(nextDates);
    if (!parsed.success) {
      notifications.show(
        errorNotificationTemplate({
          description: firstZodErrorMessage(parsed.error),
          title: t("ErrorTitle"),
        }),
      );
      return false;
    }
    const isSaved = await onSave(nextDates);
    if (isSaved) {
      onDatesChange(nextDates);
    }
    return isSaved;
  };

  const openForm = (entry?: ImportantDate) => {
    openImportantDateModal({
      entry,
      onSave: (values) =>
        saveDates(
          entry
            ? dates.map((item) => (item.id === entry.id ? { ...item, ...values } : item))
            : [...dates, createImportantDate(values)],
        ),
      personFirstName,
      usedTypes: dates.filter((item) => item.id !== entry?.id).map((item) => item.type),
    });
  };

  return (
    <PersonFactsSection
      addLabel={t("AddAction")}
      addLimitReason={
        dates.length >= CONTACT_LIMITS.maxImportantDates ? t("MaxDatesReached") : undefined
      }
      emptyText={t("Empty")}
      isBusy={isBusy}
      onAdd={() => openForm()}
      title={t("Title")}
    >
      {upcomingDates.length > 0 ? (
        <Paper className={classes["card"]} radius="md" withBorder>
          {upcomingDates.map((upcoming) => (
            <ImportantDateRow
              isBusy={isBusy}
              key={upcoming.entry.id}
              onDelete={() =>
                detachPromise(saveDates(dates.filter((item) => item.id !== upcoming.entry.id)))
              }
              onEdit={() => openForm(upcoming.entry)}
              upcoming={upcoming}
            />
          ))}
        </Paper>
      ) : null}
    </PersonFactsSection>
  );
}
