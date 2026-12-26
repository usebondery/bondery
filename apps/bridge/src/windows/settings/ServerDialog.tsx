import { ModalFooter, ModalTitle } from "@bondery/mantine-next/Modal";
import { Modal, Text, TextInput } from "@mantine/core";
import { IconServer2 } from "@tabler/icons-react";
import { useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";

export interface ServerDialogProps {
  host: string;
  onClose: () => void;
  onSubmit: (address: string) => void;
}

/** One dialog to change the server: what happens, the address, and the confirmation. */
export function ServerDialog({ host, onClose, onSubmit }: ServerDialogProps) {
  const t = useBridgeTranslations();
  const [address, setAddress] = useState("");
  const value = address.trim();

  return (
    <Modal
      centered
      onClose={onClose}
      opened
      title={
        <ModalTitle icon={<IconServer2 size={20} />} text={t("Settings.Account.DifferentServer")} />
      }
      withCloseButton={false}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (value.length > 0) {
            onSubmit(value);
          }
        }}
      >
        <Text mb="md" size="sm">
          {t("Settings.Confirm.ServerBody", { host })}
        </Text>
        <TextInput
          data-autofocus
          description={t("Welcome.ServerHelp")}
          label={t("Settings.Account.ServerLabel")}
          leftSection={<IconServer2 size={16} />}
          onChange={(event) => setAddress(event.currentTarget.value)}
          placeholder={t("Welcome.ServerPlaceholder")}
          spellCheck={false}
          value={address}
        />
        <ModalFooter
          actionDisabledReason={value.length === 0 ? t("Welcome.ServerMissing") : null}
          actionLabel={t("Settings.Confirm.ServerAction")}
          actionType="submit"
          cancelLabel={t("Settings.Confirm.Cancel")}
          onCancel={onClose}
        />
      </form>
    </Modal>
  );
}
