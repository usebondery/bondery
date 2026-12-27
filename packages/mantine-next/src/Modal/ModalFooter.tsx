"use client";

import type { MantineSpacing } from "@mantine/core";
import { Button, Flex, Group, Stack, Switch, VisuallyHidden } from "@mantine/core";
import { IconCheck, IconTrash } from "@tabler/icons-react";
import { type ReactElement, type ReactNode, useId } from "react";
import { ActionButton } from "#ActionButton/ActionButton.js";

/** Equal-width actions below `sm`. Hug content from `sm` up. */
const MOBILE_EQUAL_BUTTON_FLEX = { base: 1, sm: "none" } as const;

export interface ModalFooterProps {
  actionColor?: string;
  actionDisabled?: boolean;
  /** Why the action is off. Prefer it over `actionDisabled`, which gives the user no reason. */
  actionDisabledReason?: string | null;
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
  onAction?: () => void;
  onBack?: () => void;
  onCancel?: () => void;
  onCreateMoreChange?: (checked: boolean) => void;
  onDanger?: () => void;
}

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
  actionDisabledReason,
}: ModalFooterProps): ReactElement {
  const createMoreDescriptionId = useId();
  const showDanger = Boolean(dangerLabel && onDanger);
  const showBack = Boolean(backLabel && onBack);
  const showCancel = Boolean(cancelLabel && onCancel);
  const showAction = Boolean(actionLabel);
  const showRightCluster = showCancel || showAction;
  const singleAction = showAction && !showCancel && !showBack && !showDanger;
  const showCreateMore = !showDanger && !showBack && Boolean(createMoreLabel && onCreateMoreChange);
  const resolvedActionLeftSection = singleAction
    ? actionLeftSection
    : actionLeftSection ||
      (!actionRightSection && showAction ? <IconCheck size={16} /> : undefined);
  const resolvedDangerLeftSection = dangerLeftSection ?? <IconTrash size={16} />;

  const actionSharedProps = {
    children: actionLabel,
    color: actionColor,
    disabled: actionDisabled,
    leftSection: resolvedActionLeftSection,
    loading: actionLoading,
    rightSection: actionRightSection,
    variant: actionVariant,
  };
  const renderActionButton = (layoutProps: {
    flex?: typeof MOBILE_EQUAL_BUTTON_FLEX;
    fullWidth?: boolean;
  }) => {
    if (actionHref) {
      return (
        <Button
          component="a"
          href={actionHref}
          rel={actionRel}
          target={actionTarget}
          {...layoutProps}
          {...actionSharedProps}
        />
      );
    }
    // One caller always gets the same component: a swap would remount the button and drop its focus.
    if (actionDisabled !== undefined && actionDisabledReason === undefined) {
      return (
        <Button onClick={onAction} type={actionType} {...layoutProps} {...actionSharedProps} />
      );
    }
    const { disabled: _disabled, ...shared } = actionSharedProps;
    return (
      <ActionButton
        disabledReason={actionDisabledReason}
        onClick={onAction}
        type={actionType}
        {...layoutProps}
        {...shared}
      />
    );
  };

  if (singleAction) {
    return <Stack mt={mt}>{renderActionButton({ fullWidth: true })}</Stack>;
  }

  const resolveLeftSlot = () => {
    if (showDanger || showBack) {
      return (
        <Group gap="sm" w={{ base: "100%", sm: "auto" }} wrap="nowrap">
          {showDanger ? (
            <Button
              color="red"
              disabled={dangerDisabled}
              flex={MOBILE_EQUAL_BUTTON_FLEX}
              leftSection={resolvedDangerLeftSection}
              onClick={onDanger}
              type="button"
              variant="light"
            >
              {dangerLabel}
            </Button>
          ) : null}
          {showBack ? (
            <Button
              disabled={backDisabled}
              flex={MOBILE_EQUAL_BUTTON_FLEX}
              leftSection={backLeftSection}
              onClick={onBack}
              variant="default"
            >
              {backLabel}
            </Button>
          ) : null}
        </Group>
      );
    }
    if (showCreateMore && onCreateMoreChange) {
      return (
        <Group gap="sm" style={{ flexShrink: 0 }} wrap="nowrap">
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
            <VisuallyHidden id={createMoreDescriptionId}>
              {createMoreAriaDescription}
            </VisuallyHidden>
          ) : null}
        </Group>
      );
    }
    return null;
  };
  const leftSlot = resolveLeftSlot();

  return (
    <Flex
      align={{ base: "stretch", sm: "center" }}
      direction={{ base: "column", sm: "row" }}
      gap="sm"
      justify={
        showDanger || showBack || showCreateMore
          ? { base: "flex-start", sm: "space-between" }
          : "flex-end"
      }
      mt={mt}
      w="100%"
    >
      {leftSlot}

      {showRightCluster ? (
        <Group gap="sm" justify="flex-end" w={{ base: "100%", sm: "auto" }} wrap="nowrap">
          {showCancel ? (
            <Button
              disabled={cancelDisabled}
              flex={MOBILE_EQUAL_BUTTON_FLEX}
              onClick={onCancel}
              variant="default"
            >
              {cancelLabel}
            </Button>
          ) : null}

          {showAction ? renderActionButton({ flex: MOBILE_EQUAL_BUTTON_FLEX }) : null}
        </Group>
      ) : null}
    </Flex>
  );
}
