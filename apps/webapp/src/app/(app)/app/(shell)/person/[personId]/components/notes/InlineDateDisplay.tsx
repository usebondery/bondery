"use client";

import { formatLocalCalendarDate, toLocalCalendarDate } from "@bondery/helpers/date";
import { Badge, Popover } from "@mantine/core";
import { DatePicker } from "@mantine/dates";
import { IconCalendar } from "@tabler/icons-react";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { useState } from "react";
import { useDateFormatter as useFormatter } from "@/lib/i18n/useDateFormatter";

type InlineDateDisplayProps =
  | (NodeViewProps & { isDisplayOnly?: never })
  | { isDisplayOnly: true; timestamp: string };

function formatInlineDate(
  timestamp: string,
  formatDate: ReturnType<typeof useFormatter>["formatDate"],
) {
  const date = toLocalCalendarDate(timestamp);
  if (!date) {
    return "";
  }
  return formatDate(date, "long", { timeZone: undefined });
}

/**
 * Renders a localised date badge.
 *
 * Two modes:
 * - **Editor mode** (default): used as a Tiptap NodeView. Clicking the badge
 *   opens a DatePicker popover so the user can change the date.
 * - **Display-only mode** (`isDisplayOnly={true}`): used outside the editor
 *   (e.g. in the AI chat). Renders a non-interactive badge from a plain
 *   `timestamp` prop. No Tiptap wrapper, no popover.
 *
 * Storage is a local calendar day (`YYYY-MM-DD`). An older ISO instant is
 * read from its date prefix so the picked day does not shift west of UTC.
 */
export function InlineDateDisplay(props: InlineDateDisplayProps) {
  const formatter = useFormatter();
  const [opened, setOpened] = useState(false);

  if (props.isDisplayOnly) {
    const display = formatInlineDate(props.timestamp, formatter.formatDate);
    return (
      <span style={{ display: "inline-block", verticalAlign: "middle" }}>
        <Badge
          leftSection={<IconCalendar size={12} stroke={1.5} />}
          size="sm"
          styles={{ label: { fontWeight: 400, textTransform: "none" } }}
          variant="outline"
        >
          {display}
        </Badge>
      </span>
    );
  }

  const { node, updateAttributes } = props;
  const { timestamp } = node.attrs as { timestamp: string };
  const date = toLocalCalendarDate(timestamp);
  const display = formatInlineDate(timestamp, formatter.formatDate);

  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      style={{ display: "inline-block", verticalAlign: "middle" }}
    >
      <Popover
        onChange={setOpened}
        opened={opened}
        position="bottom-start"
        shadow="md"
        withinPortal
      >
        <Popover.Target>
          <Badge
            leftSection={<IconCalendar size={12} stroke={1.5} />}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpened((o) => !o);
            }}
            size="sm"
            styles={{
              label: { fontWeight: 400, textTransform: "none" },
              root: { cursor: "pointer" },
            }}
            variant="outline"
          >
            {display}
          </Badge>
        </Popover.Target>
        <Popover.Dropdown p="xs">
          <DatePicker
            onChange={(newDate) => {
              const next = toLocalCalendarDate(newDate);
              if (next) {
                updateAttributes({ timestamp: formatLocalCalendarDate(next) });
                setOpened(false);
              }
            }}
            value={date}
          />
        </Popover.Dropdown>
      </Popover>
    </NodeViewWrapper>
  );
}
