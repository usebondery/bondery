import { Paper } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import classes from "./ContactsTableCard.module.css";

interface ContactsTableCardProps {
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

/** The card around a people table and its Load more row. A phone has none, because the list is a card. */
export function ContactsTableCard({ children, ref }: ContactsTableCardProps) {
  return (
    <Paper
      className={classes["card"]}
      p={{ base: 0, sm: "md" }}
      radius="md"
      ref={ref}
      shadow="sm"
      withBorder
    >
      {children}
    </Paper>
  );
}
