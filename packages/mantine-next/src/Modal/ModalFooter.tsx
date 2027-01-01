"use client";

import type { MantineSpacing } from "@mantine/core";
import { Box, Button, Group, Stack, Switch, VisuallyHidden } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconCheck, IconTrash } from "@tabler/icons-react";
import { type ReactElement, type ReactNode, useId } from "react";
import { PHONE_MEDIA_QUERY } from "#utils/phoneMediaQuery.js";

/** Phone actions are full-width pills with a 44px touch target. */
const PHONE_BUTTON_PROPS = { fullWidth: true, h: "2.75rem", radius: "xl", size: "md" } as const;

export interface ModalFooterProps {
  actionColor?: string;
  actionDisabled?: boolean;
  actionHref?: string;
  actionLabel?: string;
  actionLeftSection?: ReactNode;
  actionLoading?: boolean;
  actionRel?: string;
  actionRightSection?: ReactNode;
  actionTarget?: string;
  actionType?: "button" | "submit";
  actionVariant?: "filled" | "light" | "outline" | "subtle" | "default";
  backDisabled?: boolean;
  backLabel?: string;
  backLeftSection?: ReactNode;
  cancelDisabled?: boolean;
  cancelLabel?: string;
  createMoreAriaDescription?: string;
  createMoreChecked?: boolean;
  createMoreDisabled?: boolean;
  createMoreLabel?: string;
  dangerDisabled?: boolean;
  dangerLabel?: string;
  dangerLeftSection?: ReactNode;
  mt?: MantineSpacing;
  /** With `actionHref` it runs when the link opens, for example to copy a value first. */
  onAction?: () => void;
  onBack?: () => void;
  onCancel?: () => void;
  onCreateMoreChange?: (checked: boolean) => void;
  onDanger?: () => void;
}

/**
 * Modal actions. From `sm` up they sit in one row with the primary action last.
 *
 * Below `sm` they stack as full-width pills: the primary action first, then Cancel or Back, then
 * the danger action. The two layouts differ in DOM order, not only in CSS, so the focus order
 * always matches what the reader sees.
 */
export function ModalFooter({
  mt = "md",
  dangerLabel,
  onDanger,
  dangerDisabled,
  dangerLeftSection,
  backLabel,
  onBack,
  backDisabled,
  backLeftSection,
  cancelLabel,
  onCancel,
  cancelDisabled,
  createMoreAriaDescription,
  createMoreChecked = false,
  createMoreDisabled,
  createMoreLabel,
  onCreateMoreChange,
  actionLabel,
  onAction,
  actionHref,
  actionRel,
  actionTarget,
  actionType = "button",
  actionColor,
  actionVariant = "filled",
  actionLeftSection,
  actionRightSection,
  actionLoading = false,
  actionDisabled,
}: ModalFooterProps): ReactElement {
  const createMoreDescriptionId = useId();
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY, false, { getInitialValueInEffect: false });
  const buttonLayoutProps = isPhone ? PHONE_BUTTON_PROPS : {};
  const showDanger = Boolean(dangerLabel && onDanger);
  const showBack = Boolean(backLabel && onBack);
  const showCancel = Boolean(cancelLabel && onCancel);
  const showAction = Boolean(actionLabel);
  const singleAction = showAction && !showCancel && !showBack && !showDanger;
  const showCreateMore =
    !singleAction && !showDanger && !showBack && Boolean(createMoreLabel && onCreateMoreChange);
  const resolvedActionLeftSection = singleAction
    ? actionLeftSection
    : actionLeftSection ||
      (!actionRightSection && showAction ? <IconCheck size={16} /> : undefined);

  const actionSharedProps = {
    children: actionLabel,
    color: actionColor,
    disabled: actionDisabled,
    leftSection: resolvedActionLeftSection,
    loading: actionLoading,
    rightSection: actionRightSection,
    variant: actionVariant,
  };
  const renderActionButton = () =>
    actionHref ? (
      <Button
        component="a"
        href={actionHref}
        onClick={onAction}
        rel={actionRel}
        target={actionTarget}
        {...buttonLayoutProps}
        {...actionSharedProps}
      />
    ) : (
      <Button onClick={onAction} type={actionType} {...buttonLayoutProps} {...actionSharedProps} />
    );

  const actionButton = showAction ? renderActionButton() : null;
  const cancelButton = showCancel ? (
    <Button
      disabled={cancelDisabled}
      onClick={onCancel}
      type="button"
      variant="default"
      {...buttonLayoutProps}
    >
      {cancelLabel}
    </Button>
  ) : null;
  const backButton = showBack ? (
    <Button
      disabled={backDisabled}
      leftSection={backLeftSection}
      onClick={onBack}
      type="button"
      variant="default"
      {...buttonLayoutProps}
    >
      {backLabel}
    </Button>
  ) : null;
  const dangerButton = showDanger ? (
    <Button
      color="red"
      disabled={dangerDisabled}
      leftSection={dangerLeftSection ?? <IconTrash size={16} />}
      onClick={onDanger}
      type="button"
      variant="light"
      {...buttonLayoutProps}
    >
      {dangerLabel}
    </Button>
  ) : null;
  const createMoreSwitch =
    showCreateMore && onCreateMoreChange ? (
      <Box style={{ flexShrink: 0 }}>
        <Switch
          aria-describedby={createMoreAriaDescription ? createMoreDescriptionId : undefined}
          checked={createMoreChecked}
          disabled={createMoreDisabled}
          label={createMoreLabel}
          onChange={(event) => onCreateMoreChange(event.currentTarget.checked)}
          size="sm"
          styles={{ label: { whiteSpace: "nowrap" } }}
        />
        {createMoreAriaDescription ? (
          <VisuallyHidden id={createMoreDescriptionId}>{createMoreAriaDescription}</VisuallyHidden>
        ) : null}
      </Box>
    ) : null;

  if (isPhone) {
    return (
      <Stack className="modalFooter" gap="xs" mt={mt}>
        {createMoreSwitch}
        {actionButton}
        {cancelButton}
        {backButton}
        {dangerButton}
      </Stack>
    );
  }

  if (singleAction) {
    return (
      <Stack className="modalFooter" mt={mt}>
        {actionButton}
      </Stack>
    );
  }

  const hasLeftCluster = showDanger || showBack || showCreateMore;

  return (
    <Group
      className="modalFooter"
      gap="sm"
      justify={hasLeftCluster ? "space-between" : "flex-end"}
      mt={mt}
      w="100%"
      wrap="nowrap"
    >
      {hasLeftCluster ? (
        <Group gap="sm" wrap="nowrap">
          {dangerButton}
          {backButton}
          {createMoreSwitch}
        </Group>
      ) : null}
      {showCancel || showAction ? (
        <Group gap="sm" justify="flex-end" wrap="nowrap">
          {cancelButton}
          {actionButton}
        </Group>
      ) : null}
    </Group>
  );
}
