"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import {
  EmojiPicker,
  errorNotificationTemplate,
  getRandomEmoji,
  ModalFooter,
  ModalTitle,
} from "@bondery/mantine-next";
import { updateGroupSchema } from "@bondery/schemas";
import { Box, ColorInput, Group, Stack, TextInput } from "@mantine/core";
import { schemaResolver, useForm } from "@mantine/form";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconUsersGroup } from "@tabler/icons-react";
import { useState } from "react";
import { useCommonTranslations, useGroupsPageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { useUpdateGroupMutation } from "@/lib/query/hooks/useGroups";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { GroupDescriptionInput } from "./GroupDescriptionInput";
import { COLOR_SWATCHES, getRandomColor } from "./groupColors";

type GroupFormFieldErrors = {
  emoji?: string;
};

interface EditGroupModalProps {
  groupId: string;
  initialColor: string;
  initialDescription: string;
  initialEmoji: string;
  initialLabel: string;
}

function EditGroupModalTitle() {
  const t = useGroupsPageTranslations();
  return <ModalTitle icon={<IconUsersGroup size={24} />} text={t("EditGroupModal.Title")} />;
}

function EditGroupForm({
  groupId,
  initialLabel,
  initialEmoji,
  initialColor,
  initialDescription,
  modalId,
}: EditGroupModalProps & { modalId: string }) {
  const tCommon = useCommonTranslations();
  const t = useGroupsPageTranslations();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const updateGroupMutation = useUpdateGroupMutation(groupId);
  const isBlocking = isSubmitting;
  const { closeModal } = useModalDismiss(modalId, isBlocking);

  const form = useForm({
    // An older group can lack a color or an emoji, and the form cannot be saved without them.
    initialValues: {
      color: nonEmpty(initialColor) ?? getRandomColor(),
      description: initialDescription,
      emoji: nonEmpty(initialEmoji) ?? getRandomEmoji(),
      label: initialLabel,
    },
    mode: "controlled",
    validate: schemaResolver(updateGroupSchema, { sync: true }),
  });
  const canSubmit = updateGroupSchema.safeParse(form.values).success;

  const handleSubmit = async (values: typeof form.values) => {
    setIsSubmitting(true);

    try {
      await updateGroupMutation.mutateAsync({
        color: values.color.trim(),
        description: values.description.trim(),
        emoji: values.emoji.trim(),
        label: values.label.trim(),
      });

      closeModal();
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("EditGroupModal.CouldNotSave", { name: values.label.trim() }),
        }),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form noValidate onSubmit={form.onSubmit(handleSubmit)}>
      <Stack gap="md">
        <Group align="flex-start" gap="md">
          <Box style={{ width: 80 }}>
            <EmojiPicker
              disabled={isBlocking}
              emptyLabel={t("EmojiEmptySearch")}
              error={(form.errors as GroupFormFieldErrors).emoji}
              label={t("EmojiLabel")}
              onChange={(emoji) => form.setFieldValue("emoji", emoji)}
              placeholder={t("EmojiSelectPlaceholder")}
              searchDebounceMs={DEBOUNCE_MS.localFilter}
              searchPlaceholder={t("EmojiSearchPlaceholder")}
              value={form.values.emoji}
            />
          </Box>
          <Box style={{ flex: 1 }}>
            <TextInput
              data-autofocus
              disabled={isBlocking}
              label={t("EditGroupModal.LabelInput")}
              placeholder={t("EditGroupModal.LabelPlaceholder")}
              required
              {...form.getInputProps("label")}
            />
          </Box>
        </Group>

        <GroupDescriptionInput
          disabled={isBlocking}
          {...form.getInputProps("description")}
          value={form.values.description}
        />

        <ColorInput
          closeOnColorSwatchClick
          disabled={isBlocking}
          format="hex"
          label={t("EditGroupModal.ColorInput")}
          placeholder={t("EditGroupModal.ColorPlaceholder")}
          swatches={COLOR_SWATCHES}
          swatchesPerRow={9}
          {...form.getInputProps("color")}
        />

        <ModalFooter
          actionDisabled={isSubmitting || !canSubmit}
          actionLabel={t("EditGroupModal.SaveChanges")}
          actionLeftSection={<IconCheck size={16} />}
          actionLoading={isSubmitting}
          actionType="submit"
          cancelDisabled={isSubmitting}
          cancelLabel={t("EditGroupModal.Cancel")}
          onCancel={closeModal}
        />
      </Stack>
    </form>
  );
}

export function openEditGroupModal(props: EditGroupModalProps) {
  const modalId = createModalId("edit-group");

  modals.open({
    children: <EditGroupForm {...props} modalId={modalId} />,
    modalId,
    size: "md",
    title: <EditGroupModalTitle />,
    trapFocus: true,
  });
}
