"use client";

import { isYearlessDate } from "@bondery/helpers/date";
import { RowActionsMenu } from "@bondery/mantine-next";
import { Badge, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconBell, IconBellOff, IconPencil, IconTrash } from "@tabler/icons-react";
import { cn } from "cn";
import { toUtcDay } from "@/components/home/upcomingReminderDates";
import { useContactImportantDatesTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { IMPORTANT_DATE_TYPE_OPTIONS } from "@/lib/platform/config";
import { getUrgency, type UpcomingImportantDate } from "../../utils/importantDateUtils";
import classes from "./PersonFacts.module.css";

/** Calendar days are UTC midnight here, so no time zone moves them. */
const CALENDAR_DAY = { timeZone: "UTC" };

interface ImportantDateRowProps {
  isBusy: boolean;
  onDelete: () => void;
  onEdit: () => void;
  upcoming: UpcomingImportantDate;
}

/** The full date, then the next time it comes round. */
function DateExplanation({ upcoming }: { upcoming: UpcomingImportantDate }) {
  const t = useContactImportantDatesTranslations();
  const formatter = useDateFormatter();
  const { entry, occurrence } = upcoming;
  const day = toUtcDay(entry.date);
  const next = toUtcDay(occurrence);
  const name = t(`Types.${entry.type}`);
  const fullDate = isYearlessDate(entry.date)
    ? t("YearUnknown", { date: formatter.formatDate(day, "monthDay", CALENDAR_DAY) })
    : formatter.formatDate(day, "long", CALENDAR_DAY);

  return (
    <>
      <Text fw={600} inherit>
        {`${name}: ${fullDate}`}
      </Text>
      {t("NextOccurrence", {
        date: formatter.formatDate(next, "long", CALENDAR_DAY),
        weekday: formatter.formatDateField(next, "weekdayLong", CALENDAR_DAY),
      })}
    </>
  );
}

function ReminderLine({ upcoming }: { upcoming: UpcomingImportantDate }) {
  const t = useContactImportantDatesTranslations();
  const formatter = useDateFormatter();
  const { entry, reminderOn } = upcoming;
  const count = entry.notifyDaysBefore;

  if (!count || !reminderOn) {
    return (
      <Tooltip label={t("ReminderOffHint")}>
        <Text className={classes["line"]} component="span" size="sm">
          <IconBellOff aria-hidden size={16} />
          {t("NotifyNone")}
        </Text>
      </Tooltip>
    );
  }
  return (
    <Tooltip
      label={t("ReminderOnHint", {
        date: formatter.formatDate(toUtcDay(reminderOn), "long", CALENDAR_DAY),
      })}
    >
      <Text className={classes["line"]} component="span" size="sm">
        <IconBell aria-hidden size={16} />
        {t("ReminderBefore", { count })}
      </Text>
    </Tooltip>
  );
}

/** One important date. The row opens the form, and the three dots hold Edit and Delete. */
export function ImportantDateRow({ isBusy, onDelete, onEdit, upcoming }: ImportantDateRowProps) {
  const t = useContactImportantDatesTranslations();
  const formatter = useDateFormatter();
  const { daysLeft, entry } = upcoming;
  const day = toUtcDay(entry.date);
  const name = t(`Types.${entry.type}`);
  const emoji = IMPORTANT_DATE_TYPE_OPTIONS.find((option) => option.value === entry.type)?.emoji;

  return (
    <div className={classes["row"]}>
      <UnstyledButton
        aria-haspopup="dialog"
        className={cn(classes["open"], classes["date"])}
        disabled={isBusy}
        onClick={onEdit}
      >
        <Tooltip label={<DateExplanation upcoming={upcoming} />}>
          <span className={classes["tile"]}>
            <span className={classes["month"]}>
              {formatter.formatDateField(day, "monthShort", CALENDAR_DAY)}
            </span>
            <span className={classes["day"]}>{day.getUTCDate()}</span>
          </span>
        </Tooltip>
        <span className={classes["facts"]}>
          <span className={classes["main"]}>
            <Text component="span" display="block" fw={500} inherit>
              {emoji} {name}
            </Text>
            <ReminderLine upcoming={upcoming} />
          </span>
          <Text className={classes["note"]} component="span" size="sm">
            {entry.note}
          </Text>
          {/* The server and the browser can be on two sides of midnight. */}
          <Badge
            className={classes["chip"]}
            component="span"
            data-urgency={getUrgency(daysLeft)}
            size="lg"
            suppressHydrationWarning
            tt="none"
          >
            {formatter.daysLeft(daysLeft)}
          </Badge>
        </span>
      </UnstyledButton>
      <RowActionsMenu
        actionGroups={[
          [
            {
              disabled: isBusy,
              icon: <IconPencil size={16} />,
              key: "edit",
              label: t("EditAction"),
              onClick: onEdit,
            },
          ],
          [
            {
              color: "red",
              disabled: isBusy,
              icon: <IconTrash size={16} />,
              key: "delete",
              label: t("DeleteAction"),
              onClick: onDelete,
            },
          ],
        ]}
        label={t("ActionsLabel", { name })}
        sheetIcon={emoji}
        title={name}
      />
    </div>
  );
}
