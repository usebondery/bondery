import { ModalTitle } from "@bondery/mantine-next";
import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

function ConfirmDialog({
  opened,
  title,
  body,
  action,
  cancel,
  onConfirm,
  onClose,
}: {
  opened: boolean;
  title: string;
  body: string;
  action: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      onClose={onClose}
      opened={opened}
      title={<ModalTitle icon={<WarningMark />} isDangerous text={title} />}
    >
      <Stack gap="md">
        <Text>{body}</Text>
        <Group justify="flex-end">
          <Button onClick={() => onClose()} variant="default">
            {cancel}
          </Button>
          <Button color="red" onClick={() => onConfirm()}>
            {action}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function WarningMark(): ReactNode {
  return (
    <svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16">
      <path
        d="M8 1.5 15 14H1L8 1.5Zm0 4v4.2M8 12.2v.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export { ConfirmDialog };
