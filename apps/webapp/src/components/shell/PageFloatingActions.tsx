"use client";

import { Portal } from "@mantine/core";
import classes from "./PageFloatingActions.module.css";
import { type PageHeaderAction, PageHeaderActionIcon } from "./PageHeaderAction";

const styles = {
  bar: classes["bar"] ?? "",
};

/** Both icons render at 24px: 24 / 56 and 24 / 48. */
const PRIMARY_SIZE = 56;
const SECONDARY_SIZE = 48;
const ICON_SIZE = 24;

interface PageFloatingActionsProps {
  primaryAction?: PageHeaderAction;
  secondaryAction?: PageHeaderAction;
}

/**
 * Phone-only bar with the page actions at the bottom end of the screen. `PageHeader` renders it.
 * The bar hides while table rows are selected, because the bulk actions own the page then.
 */
export function PageFloatingActions({ primaryAction, secondaryAction }: PageFloatingActionsProps) {
  const showPrimary = primaryAction && primaryAction.phonePlacement !== "header";
  const showSecondary = secondaryAction && secondaryAction.phonePlacement !== "header";

  return (
    <Portal>
      <div className={styles.bar}>
        {showSecondary ? (
          <PageHeaderActionIcon
            action={secondaryAction}
            iconScale={ICON_SIZE / SECONDARY_SIZE}
            radius="xl"
            size={SECONDARY_SIZE}
          />
        ) : null}
        {showPrimary ? (
          <PageHeaderActionIcon
            action={primaryAction}
            iconScale={ICON_SIZE / PRIMARY_SIZE}
            radius="xl"
            size={PRIMARY_SIZE}
            variant="filled"
          />
        ) : null}
      </div>
    </Portal>
  );
}
