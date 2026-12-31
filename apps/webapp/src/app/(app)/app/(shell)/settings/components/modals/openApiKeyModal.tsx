"use client";

import { docHref } from "@bondery/helpers";
import {
  AnchorLink,
  CodeBlock,
  CopyableInput,
  errorNotificationTemplate,
  hrefAssert,
  ModalFooter,
  ModalTitle,
} from "@bondery/mantine-next";
import type { ApiKeyCreated, ApiKeyPermission } from "@bondery/schemas";
import { API_KEY_LIMITS } from "@bondery/schemas";
import { Alert, Stack, Text, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconAlertTriangle, IconKey } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { AccessLevelChoice } from "@/components/shared/AccessLevelChoice";
import { mintStepUpNonce } from "@/lib/api/domains/step-up";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { useCreateApiKeyMutation } from "@/lib/query/hooks/useApiKeys";
import { useApiKeyTestCommands } from "../../hooks/useApiKeyTestCommands";

interface OpenApiKeyModalOptions {
  apiBaseUrl: string;
  onCreated: (created: ApiKeyCreated) => void;
}

interface ApiKeyModalBodyProps extends OpenApiKeyModalOptions {
  modalId: string;
}

function ApiKeyModalBody({ modalId, onCreated, apiBaseUrl }: ApiKeyModalBodyProps) {
  const t = useSettingsPageTranslations("ApiKeys");
  const tCardDav = useSettingsPageTranslations("CardDav");
  const tCommon = useCommonTranslations();
  const [step, setStep] = useState<"create" | "reveal">("create");
  const [label, setLabel] = useState("");
  const [permission, setPermission] = useState<ApiKeyPermission>("read");
  const [fullKey, setFullKey] = useState("");
  const [isMinting, setIsMinting] = useState(false);

  const createMutation = useCreateApiKeyMutation();
  const testCommands = useApiKeyTestCommands(apiBaseUrl, fullKey);
  const docsUrl = docHref("api.authentication");

  const trimmedLabel = label.trim();
  const isBlocking = createMutation.isPending || isMinting;
  const canCreate = trimmedLabel.length > 0 && !isBlocking;

  const { closeModal } = useModalDismiss(modalId, isBlocking);

  useEffect(() => {
    modals.updateModal({
      modalId,
      // One width for both steps, so the dialog does not jump when the key is revealed.
      size: "lg",
    });
  }, [modalId]);

  const handleCreate = async () => {
    if (!canCreate) {
      return;
    }
    try {
      setIsMinting(true);
      const stepUpToken = await mintStepUpNonce();
      const created = await createMutation.mutateAsync({
        body: {
          label: trimmedLabel,
          permission,
        },
        stepUpToken,
      });
      setFullKey(created.secret);
      setStep("reveal");
      onCreated(created);
    } catch {
      notifications.show({
        ...errorNotificationTemplate({
          description: t("CreateErrorDescription"),
          title: t("CreateErrorTitle"),
        }),
      });
    } finally {
      setIsMinting(false);
    }
  };

  const handleDone = () => {
    setFullKey("");
    closeModal();
  };
  if (step === "create") {
    return (
      <Stack gap="md">
        <TextInput
          autoFocus
          data-autofocus
          disabled={isBlocking}
          label={t("LabelField")}
          maxLength={API_KEY_LIMITS.labelMaxLength}
          onChange={(event) => setLabel(event.currentTarget.value)}
          placeholder={t("LabelPlaceholder")}
          value={label}
        />
        <AccessLevelChoice<ApiKeyPermission>
          label={t("PermissionField")}
          onChange={setPermission}
          options={[
            {
              description: t("PermissionReadDescription"),
              isDisabled: isBlocking,
              label: t("PermissionReadLabel"),
              value: "read",
            },
            {
              description: t("PermissionFullDescription"),
              isDisabled: isBlocking,
              label: t("PermissionFullLabel"),
              value: "full",
            },
          ]}
          testIdPrefix="api-key-access"
          value={permission}
        />
        <ModalFooter
          actionDisabled={!canCreate}
          actionLabel={t("CreateButton")}
          actionLoading={isBlocking}
          cancelLabel={t("Cancel")}
          onAction={handleCreate}
          onCancel={closeModal}
        />
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <Alert color="yellow" icon={<IconAlertTriangle size={16} />} title={t("RevealAlertTitle")}>
        {t("RevealAlertDescription")}
      </Alert>

      <CopyableInput
        copiedLabel={t("CopiedButton")}
        copyFailedLabel={tCommon("feedback.couldNotCopy")}
        copyLabel={t("CopyButton")}
        hideLabel={tCardDav("HideLabel")}
        isMonospace
        isSecret
        label={t("SecretCodeLabel")}
        leftSection={<IconKey size={16} />}
        showLabel={tCardDav("ShowLabel")}
        value={fullKey}
      />

      <Stack gap={4}>
        <Text fw={500} size="sm">
          {t("TestRequestLabel")}
        </Text>
        <CodeBlock
          copiedLabel={t("CopiedButton")}
          copyFailedLabel={tCommon("feedback.couldNotCopy")}
          copyLabel={t("CopyButton")}
          platforms={testCommands}
        />
        <AnchorLink href={hrefAssert(docsUrl)} size="sm" target="_blank">
          {t("LearnMoreApiDocs")}
        </AnchorLink>
      </Stack>

      <ModalFooter actionLabel={t("DoneButton")} onAction={handleDone} />
    </Stack>
  );
}

function ApiKeyModalTitle() {
  const t = useSettingsPageTranslations("ApiKeys");
  return <ModalTitle icon={<IconKey size={20} stroke={1.5} />} text={t("CreateTitle")} />;
}

export function openApiKeyModal(options: OpenApiKeyModalOptions) {
  const modalId = createModalId("api-key-create");

  modals.open({
    centered: true,
    children: <ApiKeyModalBody modalId={modalId} {...options} />,
    modalId,
    size: "lg",
    title: <ApiKeyModalTitle />,
  });
}
