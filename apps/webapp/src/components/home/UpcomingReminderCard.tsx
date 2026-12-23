"use client";

import { PersonAvatar } from "@bondery/mantine-next";
import type { ImportantDateType, UpcomingReminder } from "@bondery/schemas";
import { Badge, Card, Divider, Group, Stack, Text, Tooltip } from "@mantine/core";
import { IconBell, IconCircleCheck } from "@tabler/icons-react";
import {
  useContactImportantDatesTranslations,
  useHomePageTranslations,
} from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { IMPORTANT_DATE_TYPE_OPTIONS } from "@/lib/platform/config";
import { getUpcomingReminderDates } from "./upcomingReminderDates";

interface UpcomingReminderCardProps {
  onClick: () => void;
  reminder: UpcomingReminder;
}

/**
 * Returns urgency-based badge color for the notification timing.
 * - Today: red
 * - 1-2 days: orange
 * - 3-7 days: violet (brand)
 * - 8+ days: gray
 */
function getNotificationBadgeColor(
  daysUntilNotification: number,
): "gray" | "orange" | "red" | "violet" {
  if (daysUntilNotification <= 0) {
    return "red";
  }

  if (daysUntilNotification <= 2) {
    return "orange";
  }

  if (daysUntilNotification <= 7) {
    return "violet";
  }

  return "gray";
}

function getDateEmoji(type: ImportantDateType): string {
  return IMPORTANT_DATE_TYPE_OPTIONS.find((option) => option.value === type)?.emoji ?? "📌";
}

/**
 * Compact timeline-row card for upcoming reminders on the Home page.
 *
 * Layout: Date rail | Divider | Content (title + note + person) | Notification badge
 * - Single divider only (between date and content).
 * - Badge sits at the right edge of the row, no walled-off section.
 * - Person shown as subtle inline avatar + text, not a competing badge.
 * - Urgency communicated through badge color alone.
 */
export function UpcomingReminderCard({ reminder, onClick }: UpcomingReminderCardProps) {
  const t = useHomePageTranslations();
  const dateT = useContactImportantDatesTranslations();
  const formatter = useDateFormatter();

  const { daysUntilNotification: notificationInDays, eventDate } = getUpcomingReminderDates(
    reminder,
    new Date(),
  );
  const dateMonth = formatter
    .formatDateField(eventDate, "monthShort", { timeZone: "UTC" })
    .replace(".", "")
    .toUpperCase();
  const dateDay = formatter.formatDateField(eventDate, "dayTwoDigit", { timeZone: "UTC" });
  const dateTypeLabel = dateT(`Types.${reminder.importantDate.type}`);
  const dateEmoji = getDateEmoji(reminder.importantDate.type);
  const isNotificationSent = reminder.notificationSent;
  const notificationColor = isNotificationSent
    ? "gray"
    : getNotificationBadgeColor(notificationInDays);
  const personName = [reminder.person.firstName, reminder.person.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const sentAtLabel = reminder.notificationSentAt
    ? formatter.formatDateTime(new Date(reminder.notificationSentAt))
    : null;
  const resolveNotificationLabel = () => {
    if (isNotificationSent) {
      return t("NotificationSent");
    }
    if (notificationInDays === 0) {
      return t("NotificationToday");
    }
    if (notificationInDays === 1) {
      return t("NotificationTomorrow");
    }
    return t("NotificationInDays", { count: notificationInDays });
  };
  const notificationLabel = resolveNotificationLabel();
  const resolveNotificationTooltip = () => {
    if (isNotificationSent) {
      if (sentAtLabel) {
        return t("NotificationTooltipSentAt", { sentAt: sentAtLabel });
      }
      return t("NotificationSent");
    }
    if (notificationInDays === 0) {
      return t("NotificationTooltipToday");
    }
    if (notificationInDays === 1) {
      return t("NotificationTooltipTomorrow");
    }
    return t("NotificationTooltipInDays", { count: notificationInDays });
  };
  const notificationTooltip = resolveNotificationTooltip();
  const resolveNotificationAriaLabel = () => {
    if (isNotificationSent) {
      if (sentAtLabel) {
        return t("NotificationTooltipSentAt", { sentAt: sentAtLabel });
      }
      return t("NotificationSent");
    }
    return notificationLabel;
  };
  const notificationAriaLabel = resolveNotificationAriaLabel();

  return (
    <Card
      aria-label={`${dateTypeLabel}, ${personName || t("UnknownPerson")}, ${notificationAriaLabel}`}
      component="button"
      onClick={onClick}
      p={0}
      radius="md"
      shadow="none"
      style={{ cursor: "pointer", textAlign: "left", width: "100%" }}
      withBorder
    >
      {/* Main row: date | divider | avatar | date info | notification */}
      <Group align="stretch" gap="0" wrap="nowrap">
        {/* Date rail */}
        <Stack align="center" gap={0} justify="center" miw={60} px="md" py="xs">
          <Text c="var(--mantine-primary-color-filled)" fw={700} lh={1.3} size="xs">
            {dateMonth}
          </Text>
          <Text fw={700} fz={24} lh={1}>
            {dateDay}
          </Text>
        </Stack>

        <Divider my="xs" orientation="vertical" />

        {/* Avatar */}
        <Group align="center" px="md" style={{ flexShrink: 0 }} wrap="nowrap">
          <PersonAvatar person={reminder.person} size="md" />
        </Group>

        {/* Date content */}
        <Stack gap={2} justify="center" py="xs" style={{ flex: "1 1 0", minWidth: 0 }}>
          <Group align="center" gap="xs" wrap="nowrap">
            <Text aria-hidden fz={18} lh={1}>
              {dateEmoji}
            </Text>
            <Text fw={600} lh={1.3} size="md" truncate>
              {dateTypeLabel}
            </Text>
          </Group>

          {reminder.importantDate.note ? (
            <Text c="dimmed" lineClamp={1} size="sm">
              {reminder.importantDate.note}
            </Text>
          ) : null}
        </Stack>

        {/* Notification */}
        <Group
          align="center"
          px="md"
          py="xs"
          style={{ flexShrink: 0, marginLeft: "auto" }}
          wrap="nowrap"
        >
          <Tooltip label={notificationTooltip} position="left">
            <Badge
              color={notificationColor}
              leftSection={
                isNotificationSent ? (
                  <IconCircleCheck aria-hidden size={14} />
                ) : (
                  <IconBell aria-hidden size={14} />
                )
              }
              radius="xl"
              size="md"
              variant="light"
            >
              {notificationLabel}
            </Badge>
          </Tooltip>
        </Group>
      </Group>
    </Card>
  );
}
