"use client";

import { filterBySearchQuery } from "@bondery/helpers";
import {
  applyYearless,
  defaultOmitYearForDateType,
  isYearlessDate,
  toLocalCalendarDate,
} from "@bondery/helpers/date";
import { ActionIconButton } from "@bondery/mantine-next";
import type { ImportantDateType } from "@bondery/schemas";
import { Card, Group, Loader, Text, TextInput } from "@mantine/core";
import { IconBell, IconCalendarEvent, IconTrash } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { DatePickerWithPresets } from "@/components/interactions/DatePickerWithPresets";
import { SearchableComboboxPicker } from "@/components/shared/SearchableComboboxPicker";
import { SearchableComboboxPickerOption } from "@/components/shared/searchableComboboxItem";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";

type DateTypeOption = {
  disabled?: boolean;
  disabledTooltip?: string;
  icon?: ReactNode;
  label: string;
  value: string;
};

function withDisabledTypeTooltips(
  typeOptions: DateTypeOption[],
  hints: { birthdate: string; namedate: string; type: string },
): DateTypeOption[] {
  const mapped: DateTypeOption[] = [];
  for (const option of typeOptions) {
    if (!option.disabled) {
      mapped.push(option);
      continue;
    }
    if (option.value === "birthday") {
      mapped.push({ ...option, disabledTooltip: hints.birthdate });
      continue;
    }
    if (option.value === "nameday") {
      mapped.push({ ...option, disabledTooltip: hints.namedate });
      continue;
    }
    mapped.push({ ...option, disabledTooltip: hints.type });
  }
  return mapped;
}

interface ImportantDateRowCardProps {
  date: Date | null;
  datePlaceholder: string;
  deleteLabel: string;
  disabled: boolean;
  disabledBirthdateTypeHint: string;
  disabledNamedateTypeHint: string;
  disabledTypeHint: string;
  hideDeleteIcon?: boolean;
  hideNotifySelect?: boolean;
  leftAction?: React.ReactNode;
  loading: boolean;
  note: string;
  noteMaxLength: number;
  notePlaceholder: string;
  notifyDaysBefore: number | null;
  notifyOptions: Array<{ value: string; label: string }>;
  onDateChange: (value: Date | null) => void;
  onDelete: () => void;
  onNoteChange: (value: string) => void;
  onNoteCommit?: () => void;
  onNotifyChange: (value: string | null) => void;
  onTypeChange: (value: string | null) => void;
  type: ImportantDateType | null;
  typeOptions: DateTypeOption[];
  typePlaceholder: string;
}

function commitOmitYear(
  date: Date | null,
  checked: boolean,
  onDateChange: (value: Date) => void,
  setOmitYearDraft: (checked: boolean) => void,
) {
  if (date) {
    onDateChange(applyYearless(date, checked));
    return;
  }
  setOmitYearDraft(checked);
}

function commitPickerDate(
  value: Date | string | null,
  omitYearChecked: boolean,
  onDateChange: (next: Date | null) => void,
) {
  const parsed = toLocalCalendarDate(value);
  onDateChange(parsed ? applyYearless(parsed, omitYearChecked) : null);
}

export function ImportantDateRowCard({
  type,
  date,
  note,
  notifyDaysBefore,
  disabled,
  loading,
  typeOptions,
  notifyOptions,
  disabledTypeHint,
  disabledBirthdateTypeHint,
  disabledNamedateTypeHint,
  noteMaxLength,
  datePlaceholder,
  notePlaceholder,
  typePlaceholder,
  deleteLabel,
  onDateChange,
  onTypeChange,
  onNoteChange,
  onNoteCommit,
  onNotifyChange,
  onDelete,
  hideDeleteIcon = false,
  hideNotifySelect = false,
  leftAction,
}: ImportantDateRowCardProps) {
  const tCommon = useCommonTranslations();
  const searchPlaceholder = tCommon("actions.search");
  const [omitYearDraft, setOmitYearDraft] = useState<boolean | null>(null);
  const omitYearChecked = date
    ? isYearlessDate(date)
    : (omitYearDraft ?? defaultOmitYearForDateType(type));
  const dateTypeOptions = withDisabledTypeTooltips(typeOptions, {
    birthdate: disabledBirthdateTypeHint,
    namedate: disabledNamedateTypeHint,
    type: disabledTypeHint,
  });
  const notifyValue = notifyDaysBefore ? String(notifyDaysBefore) : "none";
  const notifyLabel = notifyOptions.find((option) => option.value === notifyValue)?.label ?? "";
  const selectedTypeOption = dateTypeOptions.find((option) => option.value === type);

  return (
    <Card p="sm" radius="md" shadow="none" withBorder>
      <Group align="center" gap="xs" wrap="nowrap">
        {leftAction}

        <DatePickerWithPresets
          className="min-w-44"
          disabled={disabled}
          leftSection={<IconCalendarEvent size={16} />}
          omitYear={{
            checked: omitYearChecked,
            onChange: (checked) => commitOmitYear(date, checked, onDateChange, setOmitYearDraft),
          }}
          onChange={(value) =>
            commitPickerDate(value as Date | string | null, omitYearChecked, onDateChange)
          }
          placeholder={datePlaceholder}
          size="sm"
          value={date}
        />

        <SearchableComboboxPicker
          ariaLabel={typePlaceholder}
          disabled={disabled}
          dropdownWidth={200}
          onChange={(next) => onTypeChange(next)}
          renderOptions={({ query, selectedValue }) =>
            filterBySearchQuery(dateTypeOptions, query, (option) => [option.label]).map(
              (option) => (
                <SearchableComboboxPickerOption
                  disabled={option.disabled}
                  disabledTooltip={option.disabledTooltip}
                  icon={option.icon}
                  isSelected={option.value === selectedValue}
                  key={option.value}
                  main={option.label}
                  value={option.value}
                />
              ),
            )
          }
          searchPlaceholder={searchPlaceholder}
          size="sm"
          style={{ maxWidth: "10rem", minWidth: 0 }}
          targetFallback={
            <Text c="dimmed" size="sm">
              {typePlaceholder}
            </Text>
          }
          targetItem={
            type
              ? {
                  icon: selectedTypeOption?.icon,
                  main: selectedTypeOption?.label ?? type,
                }
              : undefined
          }
          value={type ?? ""}
        />

        <TextInput
          disabled={disabled}
          maxLength={noteMaxLength}
          onBlur={onNoteCommit}
          onChange={(event) => onNoteChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && onNoteCommit) {
              event.preventDefault();
              onNoteCommit();
            }
          }}
          placeholder={notePlaceholder}
          rightSection={loading ? <Loader size="xs" /> : null}
          size="sm"
          style={{ flex: 1 }}
          value={note}
        />

        {!hideNotifySelect ? (
          <SearchableComboboxPicker
            ariaLabel={notifyLabel}
            disabled={disabled}
            dropdownWidth={200}
            onChange={onNotifyChange}
            renderOptions={({ query, selectedValue }) =>
              filterBySearchQuery(notifyOptions, query, (option) => [option.label]).map(
                (option) => (
                  <SearchableComboboxPickerOption
                    isSelected={option.value === selectedValue}
                    key={option.value}
                    main={option.label}
                    value={option.value}
                  />
                ),
              )
            }
            searchPlaceholder={searchPlaceholder}
            size="sm"
            style={{ maxWidth: "13rem", minWidth: 0 }}
            targetItem={{ main: notifyLabel }}
            targetLeftSection={<IconBell size={16} />}
            value={notifyValue}
          />
        ) : null}

        {!hideDeleteIcon ? (
          <ActionIconButton
            aria-label={deleteLabel}
            color="red"
            disabled={disabled}
            icon={<IconTrash />}
            ml="auto"
            onClick={onDelete}
            variant="subtle"
          />
        ) : null}
      </Group>
    </Card>
  );
}

export type { DateTypeOption, ImportantDateRowCardProps };
