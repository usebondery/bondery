"use client";

import { ActionIconLink, ButtonLink, hrefAssert } from "@bondery/mantine-next";
import { Popover, Tooltip } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import type { ReactNode } from "react";
import classes from "./SocialsSection.module.css";

const styles = {
  button: classes["button"] ?? "",
  openLink: classes["openLink"] ?? "",
};

/** True on a touch screen. Matches the `hover: none` rule in `SocialsSection.module.css`. */
function hasNoHover(): boolean {
  return window.matchMedia("(hover: none)").matches;
}

export interface SocialPopoverButtonProps {
  ariaLabel: string;
  children: ReactNode;
  color: string;
  disabled?: boolean;
  field: string;
  href?: string;
  icon: ReactNode;
  isOpen: boolean;
  loading?: boolean;
  onCancelClose: () => void;
  onHoverOpen: (field: string) => void;
  onLinkClick?: () => void;
  onScheduleClose: (field: string) => void;
  target?: "_blank";
  tooltipLabel: string;
}

/**
 * Channel icon with an edit popover. With a mouse, hover opens the popover and a click follows
 * the link. On a touch screen there is no hover, so a tap opens the popover, which then also
 * holds the link. Without this a tap on a filled channel leaves the page and never edits it.
 */
export function SocialPopoverButton({
  field,
  isOpen,
  color,
  ariaLabel,
  tooltipLabel,
  disabled,
  loading = false,
  href,
  target,
  icon,
  onHoverOpen,
  onLinkClick,
  onScheduleClose,
  onCancelClose,
  children,
}: SocialPopoverButtonProps) {
  const canNavigate = Boolean(href) && !loading;

  return (
    <Popover
      arrowPosition="center"
      middlewares={{ flip: true, shift: true }}
      offset={8}
      onDismiss={() => onScheduleClose(field)}
      opened={isOpen}
      position="bottom"
      shadow="md"
      withArrow
      withinPortal
      zIndex={200}
    >
      <Popover.Target>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: hover/focus wrapper for Mantine Popover.Target */}
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: same wrapper; the focusable child is the link inside it */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: touch only; the keyboard opens the popover through focus */}
        <span
          onBlurCapture={(event) => {
            const nextFocused = event.relatedTarget as Node | null;
            if (!event.currentTarget.contains(nextFocused)) {
              onScheduleClose(field);
            }
          }}
          onClick={(event) => {
            if (hasNoHover()) {
              event.preventDefault();
              onCancelClose();
              onHoverOpen(field);
            }
          }}
          onFocusCapture={() => {
            onCancelClose();
            onHoverOpen(field);
          }}
          onMouseEnter={() => {
            onCancelClose();
            onHoverOpen(field);
          }}
          onMouseLeave={() => onScheduleClose(field)}
          style={{ display: "inline-flex" }}
        >
          <Tooltip label={tooltipLabel}>
            <ActionIconLink
              ariaLabel={ariaLabel}
              className={styles.button}
              color={color}
              disabled={disabled && !loading}
              href={canNavigate && href ? hrefAssert(href) : undefined}
              icon={icon}
              loading={loading}
              onClick={() => {
                if (canNavigate && !hasNoHover()) {
                  onLinkClick?.();
                }
              }}
              size="lg"
              target={target}
              variant="light"
            />
          </Tooltip>
        </span>
      </Popover.Target>

      <Popover.Dropdown
        // The field takes focus when it opens. That blurs the icon, which would close the popover.
        onFocusCapture={onCancelClose}
        onMouseEnter={onCancelClose}
        onMouseLeave={() => onScheduleClose(field)}
        p="sm"
      >
        {canNavigate && href ? (
          <div className={styles.openLink}>
            <ButtonLink
              color={color}
              fullWidth
              href={hrefAssert(href)}
              leftSection={<IconExternalLink size={16} />}
              mb="xs"
              onClick={onLinkClick}
              size="md"
              target={target}
              variant="light"
            >
              {tooltipLabel}
            </ButtonLink>
          </div>
        ) : null}
        {children}
      </Popover.Dropdown>
    </Popover>
  );
}
