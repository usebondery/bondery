"use client";

import type { DocId } from "@bondery/helpers";
import { ActionIconButton, ActionIconLink, type AppHref, HelpButton } from "@bondery/mantine-next";
import { Box, Flex, Group, Title } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import { IconArrowLeft } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { PageFloatingActions } from "./PageFloatingActions";
import classes from "./PageHeader.module.css";
import {
  type PageHeaderAction,
  PageHeaderActionButton,
  PageHeaderActionIcon,
} from "./PageHeaderAction";
import { PageItemActionBar, type PageItemActions, PageItemMenu } from "./PageItemActions";

const styles = {
  controls: classes["controls"] ?? "",
  title: classes["title"] ?? "",
};

interface PageHeaderProps {
  backHref?: AppHref;
  backOnClick?: () => void;
  /**
   * Controls that change what the page shows, such as a view switch or a time window.
   * They stay in the header at every width and span the full width on a phone.
   */
  controls?: ReactNode;
  helpDoc?: DocId;
  helpLabel?: string;
  icon: Icon;
  /**
   * Actions on the item this page shows. Desktop: a kebab at the end of the title row. Phone: a
   * floating bar that replaces the floating page actions, so list the primary action here too.
   */
  itemActions?: PageItemActions;
  /** Main action. A phone shows it as a floating icon button. */
  primaryAction?: PageHeaderAction;
  /** Second action. A phone shows it beside the primary one. */
  secondaryAction?: PageHeaderAction;
  title: string;
}

/**
 * Page title row with its actions.
 *
 * From `sm` up the actions are labelled buttons beside the title. Below `sm` they leave the
 * header and float at the bottom end of the screen as icon buttons, in reach of the thumb. An
 * action with `phonePlacement: "header"` stays in the title row as an icon button instead.
 */
export function PageHeader({
  icon: HeaderIcon,
  title,
  helpDoc,
  helpLabel,
  itemActions,
  controls,
  primaryAction,
  secondaryAction,
  backHref,
  backOnClick,
}: PageHeaderProps) {
  const tCommon = useCommonTranslations();
  const actions = [secondaryAction, primaryAction].filter((action) => action !== undefined);
  const headerActions = actions.filter((action) => action.phonePlacement === "header");
  const hasBack = Boolean(backOnClick ?? backHref);
  const hasItemBar = itemActions !== undefined && itemActions.phoneBar !== false;
  const hasFloatingActions = !hasItemBar && actions.length > headerActions.length;

  return (
    <Flex
      align={{ base: "stretch", sm: "center" }}
      data-page-floating-actions={hasItemBar || hasFloatingActions || undefined}
      direction={{ base: "column", sm: "row" }}
      gap="sm"
      mb={{ base: "md", sm: "xl" }}
    >
      <Group flex={1} gap="sm" miw={0} wrap="nowrap">
        {backOnClick ? (
          <ActionIconButton
            aria-label={tCommon("a11y.back")}
            icon={<IconArrowLeft />}
            onClick={backOnClick}
            size="xl"
            variant="default"
          />
        ) : null}
        {!backOnClick && backHref ? (
          <ActionIconLink
            ariaLabel={tCommon("a11y.back")}
            href={backHref}
            icon={<IconArrowLeft />}
            size="xl"
            variant="default"
          />
        ) : null}
        <Box
          component="span"
          display={{ base: hasBack ? "none" : "inline-flex", sm: "inline-flex" }}
          style={{ flexShrink: 0 }}
        >
          <HeaderIcon size={28} stroke={1.5} />
        </Box>
        <Title className={styles.title} lineClamp={2} order={1}>
          {title}
        </Title>
        {helpLabel ? <HelpButton doc={helpDoc} label={helpLabel} /> : null}
        {itemActions || headerActions.length > 0 ? (
          <Group gap="xs" ms="auto" wrap="nowrap">
            {headerActions.map((action) => (
              <PageHeaderActionIcon action={action} hiddenFrom="sm" key={action.label} size={44} />
            ))}
            {itemActions ? <PageItemMenu {...itemActions} /> : null}
          </Group>
        ) : null}
      </Group>

      {controls ? <Box className={styles.controls}>{controls}</Box> : null}

      {actions.length > 0 ? (
        <Group gap="sm" visibleFrom="sm" wrap="nowrap">
          {secondaryAction ? (
            <PageHeaderActionButton action={secondaryAction} variant="outline" />
          ) : null}
          {primaryAction ? <PageHeaderActionButton action={primaryAction} /> : null}
        </Group>
      ) : null}

      {hasItemBar ? <PageItemActionBar icon={HeaderIcon} {...itemActions} /> : null}

      {hasFloatingActions ? (
        <PageFloatingActions primaryAction={primaryAction} secondaryAction={secondaryAction} />
      ) : null}
    </Flex>
  );
}
