"use client";

import type { DocId } from "@bondery/helpers";
import { ActionIconButton, ActionIconLink, type AppHref, HelpButton } from "@bondery/mantine-next";
import { Box, Flex, Group, Title } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import { IconArrowLeft } from "@tabler/icons-react";
import { cn } from "cn";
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
import { PhoneScrollTitle, type PhoneScrollTitleProps } from "./PhoneScrollTitle";
import { PhoneTitleBar } from "./PhoneTitleBar";

const styles = {
  controls: classes["controls"] ?? "",
  header: classes["header"] ?? "",
  srOnlyOnPhone: classes["srOnlyOnPhone"] ?? "",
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
  /**
   * Keeps the logo in the phone top bar, for Home only. The title is then for assistive
   * technology on a phone.
   */
  phoneLogo?: boolean;
  /** Main action. A phone shows it as a floating icon button. */
  primaryAction?: PageHeaderAction;
  /** Second action. A phone shows it beside the primary one. */
  /**
   * For a page about one item, whose content shows a large name. A phone shows this name in the
   * top bar after the large one scrolls away, in place of `title`.
   */
  scrollTitle?: PhoneScrollTitleProps;
  secondaryAction?: PageHeaderAction;
  title: string;
}

/**
 * Page title row with its actions.
 *
 * Below `sm` the title, the back button and the help button are in the shell top bar, where they
 * take the place of the logo. Only `controls` stay in the page.
 *
 * From `sm` up the actions are labelled buttons beside the title. Below `sm` they leave the
 * header and float at the bottom end of the screen as icon buttons, in reach of the thumb. An
 * action with `phonePlacement: "header"` stays in the top bar as an icon button instead.
 */
export function PageHeader({
  icon: HeaderIcon,
  title,
  helpDoc,
  helpLabel,
  itemActions,
  controls,
  phoneLogo = false,
  primaryAction,
  scrollTitle,
  secondaryAction,
  backHref,
  backOnClick,
}: PageHeaderProps) {
  const tCommon = useCommonTranslations();
  const actions = [secondaryAction, primaryAction].filter((action) => action !== undefined);
  const headerActions = actions.filter((action) => action.phonePlacement === "header");
  const hasControls = Boolean(controls);
  const hasItemBar = itemActions !== undefined && itemActions.phoneBar !== false;
  const hasFloatingActions = !hasItemBar && actions.length > headerActions.length;

  const titleRow = (
    <>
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
      <Box component="span" style={{ flexShrink: 0 }} visibleFrom="sm">
        <HeaderIcon size={28} stroke={1.5} style={{ display: "block" }} />
      </Box>
      <Title
        className={cn(styles.title, (phoneLogo || scrollTitle) && styles.srOnlyOnPhone)}
        order={1}
      >
        {title}
      </Title>
      {scrollTitle ? <PhoneScrollTitle {...scrollTitle} /> : null}
      {helpLabel ? <HelpButton doc={helpDoc} label={helpLabel} /> : null}
      {headerActions.length > 0 ? (
        <Group gap="xs" hiddenFrom="sm" ms="auto" wrap="nowrap">
          {headerActions.map((action) => (
            <PageHeaderActionIcon action={action} key={action.label} size={44} />
          ))}
        </Group>
      ) : null}
    </>
  );

  return (
    <Flex
      align={{ base: "stretch", sm: "center" }}
      className={styles.header}
      data-controls={hasControls || undefined}
      direction={{ base: "column", sm: "row" }}
      gap="sm"
      mb={{ base: 0, sm: "xl" }}
    >
      {phoneLogo ? (
        <Group flex={1} gap="sm" miw={0} wrap="nowrap">
          {titleRow}
        </Group>
      ) : (
        <PhoneTitleBar>{titleRow}</PhoneTitleBar>
      )}

      {hasControls ? <Box className={styles.controls}>{controls}</Box> : null}

      {actions.length > 0 || itemActions ? (
        <Group gap="sm" visibleFrom="sm" wrap="nowrap">
          {secondaryAction ? (
            <PageHeaderActionButton action={secondaryAction} variant="outline" />
          ) : null}
          {primaryAction ? <PageHeaderActionButton action={primaryAction} /> : null}
          {itemActions ? <PageItemMenu {...itemActions} /> : null}
        </Group>
      ) : null}

      {hasItemBar ? <PageItemActionBar icon={HeaderIcon} {...itemActions} /> : null}

      {hasFloatingActions ? (
        <PageFloatingActions primaryAction={primaryAction} secondaryAction={secondaryAction} />
      ) : null}
    </Flex>
  );
}
