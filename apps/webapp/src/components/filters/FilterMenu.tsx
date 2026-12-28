"use client";

import {
  ModalFooter,
  ModalTitle,
  PHONE_MEDIA_QUERY,
  ToolbarMenuButton,
} from "@bondery/mantine-next";
import { Button, Group, Modal, Popover, Stack } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconFilter } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";

interface FilterMenuProps {
  /**
   * The filter fields. Pass `withinPortal` to their dropdowns: a popover closes on a click in a
   * portal, and a phone sheet would clip a dropdown that is not in one.
   */
  children: (field: { withinPortal: boolean }) => ReactNode;
  /** A filter value is set. The button gets the primary color and Reset is enabled. */
  isActive: boolean;
  /** Button label, and title of the sheet on a phone. */
  label: string;
  onReset: () => void;
  resetLabel: string;
}

/**
 * Filter button with its fields: a popover on desktop, a bottom sheet on a phone.
 * Fields apply at once, so the sheet has Done and not Apply.
 */
export function FilterMenu({ children, isActive, label, onReset, resetLabel }: FilterMenuProps) {
  const tCommon = useCommonTranslations();
  const [opened, setOpened] = useState(false);
  // Read only after a tap on the button, so the first paint does not depend on it.
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY) ?? false;
  const close = () => setOpened(false);

  return (
    <>
      <Popover onChange={setOpened} opened={opened && !isPhone} position="bottom-end">
        <Popover.Target>
          <ToolbarMenuButton
            icon={<IconFilter size={16} />}
            isActive={isActive}
            onClick={() => setOpened((current) => !current)}
            opened={opened}
            size="sm"
          >
            {label}
          </ToolbarMenuButton>
        </Popover.Target>
        <Popover.Dropdown w="max-content">
          <Stack gap="sm">
            <Group justify="flex-end">
              <Button
                color="gray"
                disabled={!isActive}
                onClick={onReset}
                size="compact-sm"
                variant="subtle"
              >
                {resetLabel}
              </Button>
            </Group>
            {children({ withinPortal: false })}
          </Stack>
        </Popover.Dropdown>
      </Popover>

      <Modal
        onClose={close}
        opened={opened && isPhone}
        title={<ModalTitle icon={<IconFilter size={24} />} text={label} />}
      >
        <Stack gap="md">{children({ withinPortal: true })}</Stack>
        <ModalFooter
          actionLabel={tCommon("actions.done")}
          cancelDisabled={!isActive}
          cancelLabel={resetLabel}
          onAction={close}
          onCancel={onReset}
        />
      </Modal>
    </>
  );
}
