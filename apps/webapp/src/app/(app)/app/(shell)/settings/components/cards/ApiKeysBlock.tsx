"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, HelpButton } from "@bondery/mantine-next";
import { API_KEY_LIMITS, type ApiKeyCreated, type ApiKeyListItem } from "@bondery/schemas";
import { Button, Code, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconKey, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { formatLastUsedAtWithFormatter, useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { SETTINGS_API_KEYS_ID } from "@/lib/navigation/settingsSections";
import {
  useApiKeysQuery,
  useDeleteApiKeyMutation,
  useUpdateApiKeyLabelMutation,
} from "@/lib/query/hooks/useApiKeys";
import { openRevokeApiKeyConfirm } from "../../settingsAuthActions";
import { AccessBadge } from "../layout/AccessBadge";
import { ConnectionRow } from "../layout/ConnectionRow";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";
import { openApiKeyModal } from "../modals/openApiKeyModal";
import { openRenameModal } from "../modals/openRenameModal";
import { CONNECTION_ICON_PX, ROW_ACTION_ICON_SIZE } from "./ConnectionIconImg";

interface ApiKeysBlockProps {
  apiBaseUrl: string;
}

function ApiKeyRow({ apiKey, onDelete }: { apiKey: ApiKeyListItem; onDelete: () => void }) {
  const t = useSettingsPageTranslations("ApiKeys");
  const tConnections = useSettingsPageTranslations("Connections");
  const formatter = useDateFormatter();
  const updateMutation = useUpdateApiKeyLabelMutation();

  const rename = async (label: string) => {
    try {
      await updateMutation.mutateAsync({ id: apiKey.id, patch: { label } });
      return true;
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: t("EditErrorDescription"),
          title: t("EditErrorTitle"),
        }),
      );
      return false;
    }
  };

  return (
    <ConnectionRow
      actions={[
        {
          icon: <IconPencil size={ROW_ACTION_ICON_SIZE} />,
          key: "rename",
          label: tConnections("Rename"),
          onClick: () =>
            openRenameModal({
              fieldLabel: t("LabelField"),
              maxLength: API_KEY_LIMITS.labelMaxLength,
              name: apiKey.label,
              onRename: rename,
              title: tConnections("Rename"),
            }),
        },
        {
          color: "red",
          icon: <IconTrash size={ROW_ACTION_ICON_SIZE} />,
          key: "delete",
          label: t("DeleteButton"),
          onClick: onDelete,
        },
      ]}
      badge={
        <AccessBadge
          access={apiKey.permission}
          label={t(apiKey.permission === "full" ? "PermissionFullLabel" : "PermissionReadLabel")}
        />
      }
      detail={formatLastUsedAtWithFormatter(apiKey.lastUsedAt, formatter, {
        lastUsed: (time) => t("LastUsed", { time }),
        lessThanMinuteAgo: t("LessThanMinuteAgo"),
        neverUsed: t("NeverUsed"),
      })}
      icon={<IconKey size={CONNECTION_ICON_PX} stroke={1.5} />}
      menuDescription={<Code>{apiKey.keyPrefix}</Code>}
      name={apiKey.label}
    />
  );
}

export function ApiKeysBlock({ apiBaseUrl }: ApiKeysBlockProps) {
  const t = useSettingsPageTranslations("ApiKeys");
  const tCommon = useCommonTranslations();
  const { data: apiKeys = [] } = useApiKeysQuery();
  const deleteMutation = useDeleteApiKeyMutation();

  const atLimit = apiKeys.length >= API_KEY_LIMITS.maxPerUser;

  const handleCreated = (_created: ApiKeyCreated) => {
    // no-op: the API keys list query invalidates after create
  };

  const openCreateModal = async () => {
    if (atLimit) {
      return;
    }
    const stepped = await ensureFreshIdentity({ purpose: "create_api_key" });
    if (stepped !== "fresh") {
      return;
    }
    openApiKeyModal({
      apiBaseUrl,
      onCreated: handleCreated,
    });
  };

  const handleDelete = async (key: ApiKeyListItem) => {
    const stepped = await ensureFreshIdentity({
      purpose: "revoke_api_key",
      targetId: key.id,
    });
    if (stepped !== "fresh") {
      return;
    }
    openRevokeApiKeyConfirm({
      id: key.id,
      label: key.label,
      revokeApiKey: (id, stepUpToken) => deleteMutation.mutateAsync({ id, stepUpToken }),
      t,
      tCommon,
    });
  };

  const createButton = (
    <Tooltip disabled={!atLimit} label={atLimit ? t("LimitReached") : undefined}>
      <span>
        <Button
          disabled={atLimit}
          leftSection={<IconPlus size={16} />}
          onClick={() => detachPromise(openCreateModal())}
          size="sm"
          variant="outline"
        >
          {t("CreateButton")}
        </Button>
      </span>
    </Tooltip>
  );

  return (
    <SettingsGroup
      action={createButton}
      description={t("Description")}
      help={<HelpButton doc="api.authentication" label={t("DocsHelpLabel")} variant="subtle" />}
      id={SETTINGS_API_KEYS_ID}
      title={t("Title")}
    >
      {apiKeys.length === 0 ? (
        <SettingsBlock>
          <Text c="dimmed" size="sm">
            {t("EmptyTitle")}
          </Text>
        </SettingsBlock>
      ) : (
        apiKeys.map((key) => (
          <ApiKeyRow apiKey={key} key={key.id} onDelete={() => detachPromise(handleDelete(key))} />
        ))
      )}
    </SettingsGroup>
  );
}
