"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { ActionIconButton, PersonChip } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import { Button, Menu, Paper, Text, Tooltip } from "@mantine/core";
import { IconCalendarPlus, IconCheck } from "@tabler/icons-react";
import type { ReactElement } from "react";
import { useKeepInTouchTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { setOptimisticDocumentTitle } from "@/lib/metadata/navigationTitleStore";
import { optimisticPersonDocumentTitle } from "@/lib/metadata/optimisticTitles";
import { computeNextDueDate, keepInTouchDueWithoutInteraction } from "../utils/keepInTouchConfig";
import classes from "./KeepInTouchCard.module.css";
import { KeepInTouchSelect } from "./KeepInTouchSelect";

interface KeepInTouchCardProps {
  contact: Contact & { daysUntilDue: number };
  loading: boolean;
  onFrequencyChange: (value: string | null) => void;
  onLogInteraction: () => void;
  onMarkDone: () => void;
}

/** One person on the Keep in touch page: when they are due, the frequency and Done. */
export function KeepInTouchCard({
  contact,
  loading,
  onFrequencyChange,
  onLogInteraction,
  onMarkDone,
}: KeepInTouchCardProps) {
  const t = useKeepInTouchTranslations();
  const formatter = useDateFormatter();

  const { daysUntilDue, keepFrequencyDays, lastInteraction } = contact;
  const personName = [contact.firstName, contact.lastName].filter(Boolean).join(" ");
  const nextDueDate = computeNextDueDate(lastInteraction, keepFrequencyDays);
  const isOverdue = Number.isFinite(daysUntilDue) && daysUntilDue < 0;

  const dueLabel = (() => {
    if (keepInTouchDueWithoutInteraction(lastInteraction, keepFrequencyDays)) {
      return t("DueToday");
    }
    if (!nextDueDate) {
      return "—";
    }
    if (isOverdue) {
      return t("OverdueBy", { days: Math.abs(daysUntilDue) });
    }
    return daysUntilDue === 0 ? t("DueToday") : t("DueIn", { days: daysUntilDue });
  })();

  const lastMetLabel = (() => {
    const lastMet = lastInteraction
      ? new Date(lastInteraction.includes("T") ? lastInteraction : `${lastInteraction}T12:00:00`)
      : null;
    if (!(lastMet && Number.isFinite(lastMet.getTime()))) {
      return t("LastMetNever");
    }
    const now = new Date();
    return lastMet.toDateString() === now.toDateString()
      ? t("LastMetToday")
      : t("LastMetRelative", { time: formatter.relativeTime(lastMet, now) });
  })();

  const doneMenu = (target: ReactElement) => (
    <Menu position="bottom-end" trigger="click-hover" withArrow>
      <Menu.Target>{target}</Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<IconCheck size={14} />} onClick={onMarkDone}>
          {t("MarkAsDone")}
        </Menu.Item>
        <Menu.Item leftSection={<IconCalendarPlus size={14} />} onClick={onLogInteraction}>
          {t("LogInteraction")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );

  return (
    <Paper className={classes["card"]} p="sm" radius="md" withBorder>
      <div className={classes["person"]}>
        <PersonChip
          href={`${WEBAPP_ROUTES.PERSON}/${contact.id}`}
          isClickable
          onNavigate={() => setOptimisticDocumentTitle(optimisticPersonDocumentTitle(contact))}
          person={contact}
          showHoverCard
          size="md"
          truncate
        />
      </div>
      <Tooltip
        disabled={!nextDueDate}
        events={{ focus: true, hover: true, touch: true }}
        label={
          nextDueDate
            ? t("DueDateLabel", { date: formatter.formatDate(nextDueDate, "short") })
            : undefined
        }
      >
        <Text c={isOverdue ? "red" : "dimmed"} className={classes["due"]} size="sm" ta="end">
          {dueLabel}
        </Text>
      </Tooltip>
      <Text c="dimmed" className={classes["met"]} size="xs">
        {lastMetLabel}
      </Text>
      <div className={classes["actions"]}>
        <div className={classes["frequency"]}>
          <KeepInTouchSelect
            ariaLabel={t("SelectFrequencyAriaLabel", { name: personName })}
            compact
            disabled={loading}
            onChange={onFrequencyChange}
            value={keepFrequencyDays?.toString() ?? "none"}
          />
        </div>
        <div>
          {doneMenu(
            <ActionIconButton
              aria-label={t("MarkAsDoneFor", { name: personName })}
              color="green"
              icon={<IconCheck />}
              loading={loading}
              variant="light"
              visibleFrom="sm"
            />,
          )}
          {doneMenu(
            <Button
              color="green"
              fullWidth
              h={44}
              hiddenFrom="sm"
              leftSection={<IconCheck size={18} />}
              loading={loading}
              variant="light"
            >
              {t("MarkComplete")}
            </Button>,
          )}
        </div>
      </div>
    </Paper>
  );
}
