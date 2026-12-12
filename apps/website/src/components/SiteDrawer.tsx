"use client";

import { ActionIconButton } from "@bondery/mantine-next";
import { Drawer } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import type { ReactElement, ReactNode } from "react";
import classes from "./SiteDrawer.module.css";

type SiteDrawerPosition = "left" | "right";

type SiteDrawerProps = {
  children: ReactNode;
  closeLabel: string;
  contentAriaLabel?: string;
  hiddenFrom?: "sm" | "lg";
  onClose: () => void;
  opened: boolean;
  position?: SiteDrawerPosition;
  size?: string | number;
  title?: ReactNode;
};

export function SiteDrawer({
  children,
  closeLabel,
  contentAriaLabel,
  hiddenFrom,
  onClose,
  opened,
  position = "right",
  size = "xs",
  title,
}: SiteDrawerProps): ReactElement {
  return (
    <Drawer.Root
      classNames={{ body: classes["body"], content: classes["content"] }}
      hiddenFrom={hiddenFrom}
      onClose={onClose}
      opened={opened}
      position={position}
      size={size}
    >
      <Drawer.Overlay />
      <Drawer.Content aria-label={contentAriaLabel} data-position={position} shadow="none">
        <Drawer.Header>
          {title ? <Drawer.Title>{title}</Drawer.Title> : null}
          <ActionIconButton
            aria-label={closeLabel}
            icon={<IconX />}
            ms="auto"
            onClick={onClose}
            size="xl"
            variant="default"
          />
        </Drawer.Header>
        <Drawer.Body>{children}</Drawer.Body>
      </Drawer.Content>
    </Drawer.Root>
  );
}
