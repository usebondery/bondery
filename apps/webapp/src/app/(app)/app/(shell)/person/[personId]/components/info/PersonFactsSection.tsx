"use client";

import { Button, Text, Title, Tooltip } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";
import classes from "./PersonFacts.module.css";

interface PersonFactsSectionProps {
  addLabel: string;
  /** Why nothing more can be added. The button is off, and its tooltip gives this reason on hover and on a tap. */
  addLimitReason?: string;
  /** The rows. Leave it out when there are none, and the section shows `emptyText`. */
  children?: ReactNode;
  emptyText: string;
  isBusy?: boolean;
  onAdd: () => void;
  title: string;
}

/** Facts of one kind: a heading, one add button and the rows. The button is below the heading on a phone. */
export function PersonFactsSection({
  addLabel,
  addLimitReason,
  children,
  emptyText,
  isBusy = false,
  onAdd,
  title,
}: PersonFactsSectionProps) {
  return (
    <section>
      <div className={classes["heading"]}>
        <Title fw={600} order={2} size="sm">
          {title}
        </Title>
        <Tooltip
          disabled={!addLimitReason}
          events={{ focus: true, hover: true, touch: true }}
          label={addLimitReason}
        >
          {/* `data-disabled`, not `disabled`: a disabled button gets no tap, so it could not explain itself. */}
          <Button
            aria-disabled={addLimitReason ? true : undefined}
            data-disabled={addLimitReason ? true : undefined}
            disabled={isBusy}
            leftSection={<IconPlus size={16} />}
            onClick={addLimitReason ? undefined : onAdd}
            size="sm"
            variant="outline"
          >
            {addLabel}
          </Button>
        </Tooltip>
      </div>
      {children ?? (
        <Text c="dimmed" size="sm">
          {emptyText}
        </Text>
      )}
    </section>
  );
}
