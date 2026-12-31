"use client";

import {
  applyYearless,
  defaultOmitYearForDateType,
  formatLocalCalendarDate,
  isYearlessDate,
  parseLocalCalendarDate,
  toLocalCalendarDate,
} from "@bondery/helpers/date";
import { ModalFooter, ModalTitle } from "@bondery/mantine-next";
import {
  CONTACT_FIELD_MAX_LENGTHS,
  type ImportantDate,
  type ImportantDateType,
} from "@bondery/schemas";
import { Stack, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconBell, IconCalendarEvent } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import { DatePickerWithPresets } from "@/components/interactions/DatePickerWithPresets";
import { SearchableOptionSelect } from "@/components/shared/SearchableOptionSelect";
import {
  useCommonTranslations,
  useContactImportantDatesTranslations,
} from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { IMPORTANT_DATE_NOTIFY_OPTIONS, IMPORTANT_DATE_TYPE_OPTIONS } from "@/lib/platform/config";
import {
  type ImportantDateFormValues,
  isUniqueDateType,
  parseNotifyValue,
} from "../../utils/importantDateUtils";

interface ImportantDateModalOptions {
  /** The date to edit. Leave it out to add one. */
  entry?: ImportantDate;
  /** Saves the values and reports failures. The form stays open when it gives `false`. */
  onSave: (values: ImportantDateFormValues) => Promise<boolean>;
  personFirstName: string;
  /** Types of the other dates of this person. */
  usedTypes: ImportantDateType[];
}

function ImportantDateModalTitle({ isEditing }: { isEditing: boolean }) {
  const t = useContactImportantDatesTranslations();
  return (
    <ModalTitle
      icon={<IconCalendarEvent size={24} />}
      text={isEditing ? t("EditDateTitle") : t("AddAction")}
    />
  );
}

function useDateTypeOptions(usedTypes: ImportantDateType[], personFirstName: string) {
  const t = useContactImportantDatesTranslations();
  return IMPORTANT_DATE_TYPE_OPTIONS.map(({ emoji, value }) => ({
    disabled: isUniqueDateType(value) && usedTypes.includes(value),
    disabledTooltip:
      value === "birthday"
        ? t("TypeDisabledBirthdateHint", { firstName: personFirstName })
        : t("TypeDisabledNamedateHint", { firstName: personFirstName }),
    icon: emoji,
    label: t(`Types.${value}`),
    value,
  }));
}

function useNotifyOptions() {
  const t = useContactImportantDatesTranslations();
  return IMPORTANT_DATE_NOTIFY_OPTIONS.map(({ value }) => {
    const count = Number(value);
    if (value === "none") {
      return { label: t("NotifyNone"), value };
    }
    return { label: t("ReminderBefore", { count }), value };
  });
}

function ImportantDateForm({
  entry,
  modalId,
  onSave,
  personFirstName,
  usedTypes,
}: ImportantDateModalOptions & { modalId: string }) {
  const t = useContactImportantDatesTranslations();
  const tCommon = useCommonTranslations();
  const typeOptions = useDateTypeOptions(usedTypes, personFirstName);
  const notifyOptions = useNotifyOptions();
  const [type, setType] = useState<ImportantDateType>(
    () => entry?.type ?? typeOptions.find((option) => !option.disabled)?.value ?? "other",
  );
  const [date, setDate] = useState(() => (entry ? parseLocalCalendarDate(entry.date) : null));
  /** The choice before there is a date. After that, the date itself holds it. */
  const [omitYearDraft, setOmitYearDraft] = useState<boolean | null>(null);
  const [note, setNote] = useState(entry?.note ?? "");
  const [notify, setNotify] = useState(String(entry?.notifyDaysBefore ?? "none"));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { closeModal } = useModalDismiss(modalId, isSubmitting);

  const isYearOmitted = date
    ? isYearlessDate(date)
    : (omitYearDraft ?? defaultOmitYearForDateType(type));

  const handleOmitYearChange = (isOmitted: boolean) => {
    if (date) {
      setDate(applyYearless(date, isOmitted));
    } else {
      setOmitYearDraft(isOmitted);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const calendarDate = date ? formatLocalCalendarDate(date) : null;
    if (!calendarDate) {
      return;
    }
    setIsSubmitting(true);
    const isSaved = await onSave({
      date: calendarDate,
      note: note.trim() || null,
      notifyDaysBefore: parseNotifyValue(notify),
      type,
    });
    setIsSubmitting(false);
    if (isSaved) {
      closeModal();
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit}>
      <Stack gap="md">
        <SearchableOptionSelect
          ariaLabel={t("TypeLabel")}
          disabled={isSubmitting}
          label={t("TypeLabel")}
          onChange={(value) => setType(value as ImportantDateType)}
          options={typeOptions}
          value={type}
        />
        <DatePickerWithPresets
          disabled={isSubmitting}
          label={t("DateLabel")}
          leftSection={<IconCalendarEvent size={16} />}
          omitYear={{ checked: isYearOmitted, onChange: handleOmitYearChange }}
          onChange={(value) => {
            const parsed = toLocalCalendarDate(value as Date | string | null);
            setDate(parsed ? applyYearless(parsed, isYearOmitted) : null);
          }}
          placeholder={t("DatePlaceholder")}
          required
          value={date}
        />
        <TextInput
          disabled={isSubmitting}
          label={t("NoteLabel")}
          maxLength={CONTACT_FIELD_MAX_LENGTHS.dateNote}
          onChange={(event) => setNote(event.currentTarget.value)}
          value={note}
        />
        <SearchableOptionSelect
          ariaLabel={t("NotifyMe")}
          disabled={isSubmitting}
          label={t("NotifyMe")}
          onChange={setNotify}
          options={notifyOptions}
          targetLeftSection={<IconBell size={16} />}
          value={notify}
        />
        <ModalFooter
          actionDisabled={!date || isSubmitting}
          actionLabel={tCommon("actions.save")}
          actionLoading={isSubmitting}
          actionType="submit"
          cancelDisabled={isSubmitting}
          cancelLabel={tCommon("actions.cancel")}
          onCancel={closeModal}
        />
      </Stack>
    </form>
  );
}

/** Adds an important date, or edits `entry`. A dialog on desktop, a sheet on a phone. */
export function openImportantDateModal(options: ImportantDateModalOptions) {
  const modalId = createModalId("important-date");

  modals.open({
    children: <ImportantDateForm {...options} modalId={modalId} />,
    modalId,
    title: <ImportantDateModalTitle isEditing={Boolean(options.entry)} />,
  });
}
