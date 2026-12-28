// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { API_KEY_LIMITS, type ApiKeyCreated, type ApiKeyListItem } from "@bondery/schemas";
import { Box, Button, CardSection, Group, Stack, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconKey, IconPlus } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { InlineEditableInput } from "@/app/(app)/app/(shell)/person/[personId]/components/info/InlineEditableInput";
import { SearchableOptionSelect } from "@/components/shared/SearchableOptionSelect";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { formatLastUsedAtWithFormatter, useDateFormatter } from "@/lib/i18n/useDateFormatter";
import {
  useApiKeysQuery,
  useDeleteApiKeyMutation,
  useUpdateApiKeyLabelMutation,
} from "@/lib/query/hooks/useApiKeys";
import { useApiKeyPermissionOptions } from "../../hooks/useApiKeyPermissionOptions";
import { openRevokeApiKeyConfirm } from "../../settingsAuthActions";
import { SETTINGS_API_KEYS_SECTION_ID } from "../../settingsSectionIds";
import { openApiKeyModal } from "../modals/openApiKeyModal";
import { SettingsPhoneAction } from "./SettingsActionRow";
import { SettingsCredentialCard } from "./SettingsCredentialCard";
import { SettingsSection } from "./SettingsSection";

interface ApiKeysSectionProps {
  apiBaseUrl: string;
}

interface ApiKeyRowProps {
  apiKey: ApiKeyListItem;
  deleteAriaLabel: string;
  lastUsedLabel: string;
  onDelete: () => void;
  onLabelUpdated: (label: string) => void;
  permissionOptions: ReturnType<typeof useApiKeyPermissionOptions>;
}

const KEY_PREFIX_COLUMN_WIDTH = 160;
const PERMISSION_SELECT_WIDTH = 172;

function ApiKeyRow({
  apiKey,
  permissionOptions,
  lastUsedLabel,
  deleteAriaLabel,
  onDelete,
  onLabelUpdated,
}: ApiKeyRowProps) {
  const t = useSettingsPageTranslations("ApiKeys");
  const [label, setLabel] = useState(apiKey.label);
  const [isSaving, setIsSaving] = useState(false);
  const persistedLabelRef = useRef(apiKey.label);
  const persistLabel = (next: string) => {
    persistedLabelRef.current = next;
  };
  const updateMutation = useUpdateApiKeyLabelMutation();

  useEffect(() => {
    setLabel(apiKey.label);
    persistedLabelRef.current = apiKey.label;
  }, [apiKey.label]);

  const saveLabel = async () => {
    const trimmed = label.trim();
    if (!trimmed || trimmed === persistedLabelRef.current) {
      setLabel(persistedLabelRef.current);
      return;
    }

    setIsSaving(true);
    try {
      await updateMutation.mutateAsync({ id: apiKey.id, patch: { label: trimmed } });
      persistLabel(trimmed);
      setLabel(trimmed);
      onLabelUpdated(trimmed);
    } catch {
      setLabel(persistedLabelRef.current);
      notifications.show({
        ...errorNotificationTemplate({
          description: t("EditErrorDescription"),
          title: t("EditErrorTitle"),
        }),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsCredentialCard
      deleteAriaLabel={deleteAriaLabel}
      deleteTooltip={t("RevokeTooltip")}
      icon={<IconKey />}
      label={
        <InlineEditableInput
          aria-label={t("LabelField")}
          isSaving={isSaving}
          maxLength={API_KEY_LIMITS.labelMaxLength}
          onBlur={() => detachPromise(saveLabel())}
          onChange={setLabel}
          size="sm"
          style={{ width: "100%" }}
          value={label}
        />
      }
      lastUsedLabel={lastUsedLabel}
      onDelete={onDelete}
    >
      <Group gap="sm" wrap="nowrap">
        <SearchableOptionSelect
          ariaLabel={t("PermissionField")}
          disabled
          options={permissionOptions}
          style={{ flexShrink: 0, width: PERMISSION_SELECT_WIDTH }}
          value={apiKey.permission}
        />

        <Text c="dimmed" ff="monospace" size="xs" truncate w={KEY_PREFIX_COLUMN_WIDTH}>
          {apiKey.keyPrefix}
        </Text>
      </Group>
    </SettingsCredentialCard>
  );
}

export function ApiKeysSection({ apiBaseUrl }: ApiKeysSectionProps) {
  const t = useSettingsPageTranslations("ApiKeys");
  const tCommon = useCommonTranslations();
  const formatter = useDateFormatter();
  const { data: apiKeys = [] } = useApiKeysQuery();
  const deleteMutation = useDeleteApiKeyMutation();

  const atLimit = apiKeys.length >= API_KEY_LIMITS.maxPerUser;
  const permissionOptions = useApiKeyPermissionOptions();

  const lastUsedLabel = (lastUsedAt: string | null) =>
    formatLastUsedAtWithFormatter(lastUsedAt, formatter, {
      lastUsed: (time) => t("LastUsed", { time }),
      lessThanMinuteAgo: t("LessThanMinuteAgo"),
      neverUsed: t("NeverUsed"),
    });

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
    <SettingsSection
      action={<Box visibleFrom="sm">{createButton}</Box>}
      helpDoc="api.authentication"
      helpLabel={t("DocsHelpLabel")}
      icon={<IconKey size={20} stroke={1.5} />}
      id={SETTINGS_API_KEYS_SECTION_ID}
      title={t("Title")}
    >
      <CardSection inheritPadding py="md">
        <Stack gap="md">
          <Text c="dimmed" size="sm">
            {t("Description")}
          </Text>
          <SettingsPhoneAction>{createButton}</SettingsPhoneAction>

          {apiKeys.length === 0 ? (
            <Text c="dimmed" size="sm">
              {t("EmptyTitle")}
            </Text>
          ) : (
            <Stack gap="sm">
              {apiKeys.map((key) => (
                <ApiKeyRow
                  apiKey={key}
                  deleteAriaLabel={t("DeleteButton")}
                  key={key.id}
                  lastUsedLabel={lastUsedLabel(key.lastUsedAt)}
                  onDelete={() => detachPromise(handleDelete(key))}
                  onLabelUpdated={() => {
                    // no-op: the row already holds the saved label
                  }}
                  permissionOptions={permissionOptions}
                />
              ))}
            </Stack>
          )}
        </Stack>
      </CardSection>
    </SettingsSection>
  );
}
