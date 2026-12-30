"use client";

import { Button, Text, Title } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";
import classes from "./PersonFacts.module.css";

interface PersonFactsSectionProps {
  addLabel: string;
  /** Why nothing more can be added. It disables the button and shows as text, also on touch. */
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
  const hint = addLimitReason ?? (children ? undefined : emptyText);

  return (
    <section>
      <div className={classes["heading"]}>
        <Title fw={600} order={2} size="sm">
          {title}
        </Title>
        <Button
          disabled={Boolean(addLimitReason) || isBusy}
          leftSection={<IconPlus size={16} />}
          onClick={onAdd}
          size="sm"
          variant="outline"
        >
          {addLabel}
        </Button>
      </div>
      {children}
      {hint ? (
        <Text c="dimmed" mt={children ? "xs" : undefined} size="sm">
          {hint}
        </Text>
      ) : null}
    </section>
  );
}
