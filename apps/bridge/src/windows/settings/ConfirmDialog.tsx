import { detachPromise } from "@bondery/helpers/async";
import { ModalFooter, ModalTitle } from "@bondery/mantine-next/Modal";
import { Modal, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { useRowAction } from "../../lib/useRowAction";

export interface ConfirmDialogProps {
  action: string;
  body: string;
  /** The icon of the action button. It matches the button that opened the dialog. */
  icon: ReactNode;
  onClose: () => void;
  onConfirm: () => Promise<unknown>;
  title: string;
}

/**
 * Ask before a destructive action. Mount it to open it. Cancel has the first focus. The dialog
 * cannot close while the action runs, and it stays open when the action fails.
 */
export function ConfirmDialog({
  action,
  body,
  icon,
  onClose,
  onConfirm,
  title,
}: ConfirmDialogProps) {
  const t = useBridgeTranslations();
  const state = useRowAction();

  const confirm = async () => {
    if (await state.run(onConfirm)) {
      onClose();
    }
  };

  return (
    <Modal
      centered
      closeOnClickOutside={!state.busy}
      closeOnEscape={!state.busy}
      onClose={onClose}
      opened
      title={<ModalTitle icon={<IconAlertTriangle size={20} />} isDangerous text={title} />}
      // No close button: Cancel is then the first control, so the dialog focuses it.
      withCloseButton={false}
    >
      <Text size="sm">{body}</Text>
      <ModalFooter
        actionColor="red"
        actionLabel={action}
        actionLeftSection={icon}
        actionLoading={state.busy}
        cancelDisabled={state.busy}
        cancelLabel={t("Settings.Confirm.Cancel")}
        onAction={() => detachPromise(confirm())}
        onCancel={onClose}
      />
    </Modal>
  );
}
