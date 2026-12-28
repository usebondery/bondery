// biome-ignore-all lint/nursery/useReactCompiler: refs hold the last saved values outside render
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import { firstZodErrorMessage } from "@bondery/schemas";
import { Box, Group, Stack, Title, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPencil } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { useContactInfoTranslations } from "@/lib/i18n/generated/hooks";
import {
  type NameField,
  type NameFieldConfig,
  useContactIdentityFieldConfigs,
} from "@/lib/i18n/useContactIdentityFieldConfigs";
import { useUpdateContactMutation } from "@/lib/query/hooks/useContactMutations";
import { InlineEditableInput } from "./InlineEditableInput";

interface ContactNameFieldsProps {
  initialFirstName: string;
  initialLastName: string;
  initialMiddleName: string;
  isMyselfContact: boolean;
  personId: string;
}

/**
 * Manages inline editable name fields with isolated per-field save lifecycle.
 * Typing is local-only and each field saves independently on blur.
 */
function usePersonNameFields(
  personId: string,
  options: {
    copy: ReturnType<typeof useContactIdentityFieldConfigs>["copy"];
    fieldConfigs: NameFieldConfig[];
    initialValues: Record<NameField, string>;
    isMyselfContact: boolean;
    nameFieldValidationSchemas: ReturnType<
      typeof useContactIdentityFieldConfigs
    >["nameFieldValidationSchemas"];
  },
) {
  const { copy, fieldConfigs, initialValues, isMyselfContact, nameFieldValidationSchemas } =
    options;
  const updateContactMutation = useUpdateContactMutation(personId, {
    syncSettingsOnFirstNameChange: isMyselfContact,
  });
  const [focusedField, setFocusedField] = useState<NameField | null>(null);
  const [savingByField, setSavingByField] = useState<Record<NameField, boolean>>({
    firstName: false,
    lastName: false,
    middleName: false,
  });
  const [values, setValues] = useState<Record<NameField, string>>(initialValues);
  const [errorByField, setErrorByField] = useState<Partial<Record<NameField, string>>>({});

  const persistedValuesRef = useRef<Record<NameField, string>>(initialValues);

  const persistNameField = (field: NameField, value: string) => {
    persistedValuesRef.current[field] = value;
  };

  const setFieldError = (field: NameField, message: string | undefined) => {
    setErrorByField((previous) => ({ ...previous, [field]: message }));
  };

  const updateField = (field: NameField, value: string) => {
    setFieldError(field, undefined);
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  /** Drops an unsaved edit and returns to the last saved value. */
  const resetField = (field: NameField) => {
    updateField(field, persistedValuesRef.current[field]);
  };

  const saveField = async (field: NameField) => {
    const config = fieldConfigs.find((item) => item.field === field);
    if (!config) {
      return;
    }

    const value = values[field];
    const persistedValue = persistedValuesRef.current[field];

    if (value === persistedValue) {
      return;
    }

    const validation = nameFieldValidationSchemas[field].safeParse(value);
    if (!validation.success) {
      const message = firstZodErrorMessage(validation.error);
      setFieldError(field, message);
      notifications.show(
        errorNotificationTemplate({
          description: message,
          title: copy.validationErrorTitle,
        }),
      );
      return;
    }

    setSavingByField((previous) => ({
      ...previous,
      [field]: true,
    }));

    try {
      await updateContactMutation.mutateAsync({ [field]: value });

      persistNameField(field, value);

      notifications.show(
        successNotificationTemplate({
          description: copy.nameFieldUpdated(config.successLabel),
          title: copy.savedTitle,
        }),
      );
    } catch {
      const message = copy.updateFieldFailed(field);
      setFieldError(field, message);
      notifications.show(
        errorNotificationTemplate({
          description: message,
          title: copy.errorTitle,
        }),
      );
    } finally {
      setSavingByField((previous) => ({
        ...previous,
        [field]: false,
      }));
    }
  };

  const handleBlur = (field: NameField) => {
    setFocusedField(null);
    detachPromise(saveField(field));
  };

  return {
    errorByField,
    focusedField,
    handleBlur,
    resetField,
    savingByField,
    setFocusedField,
    updateField,
    values,
  };
}

function PhoneNameFields({
  fallbackName,
  fieldConfigs,
  names,
}: {
  fallbackName: string;
  fieldConfigs: NameFieldConfig[];
  names: ReturnType<typeof usePersonNameFields>;
}) {
  const t = useContactInfoTranslations();
  const nameButtonRef = useRef<HTMLButtonElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const {
    errorByField,
    focusedField,
    handleBlur,
    resetField,
    savingByField,
    setFocusedField,
    updateField,
    values,
  } = names;

  // A failed save opens the fields again, so the reader sees which value did not go through.
  const hasError = Object.values(errorByField).some(Boolean);
  const fullName = fieldConfigs
    .map((config) => values[config.field].trim())
    .filter(Boolean)
    .join(" ");

  const closeAndRestoreFocus = () => {
    setIsEditing(false);
    window.requestAnimationFrame(() => nameButtonRef.current?.focus());
  };

  if (!isEditing && !hasError) {
    return (
      <Title dir="auto" order={2} size="1.5rem" ta="center">
        <UnstyledButton
          fw="inherit"
          fz="inherit"
          lh={1.3}
          mih="2.75rem"
          onClick={() => setIsEditing(true)}
          ref={nameButtonRef}
          style={{ overflowWrap: "anywhere" }}
          ta="center"
          w="100%"
        >
          {fullName || fallbackName}{" "}
          <IconPencil
            aria-hidden
            color="var(--mantine-color-dimmed)"
            size={16}
            style={{ display: "inline-block", verticalAlign: "baseline" }}
          />
          <VisuallyHidden>{t("EditAction")}</VisuallyHidden>
        </UnstyledButton>
      </Title>
    );
  }

  return (
    <Stack
      dir="auto"
      gap="xs"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsEditing(false);
        }
      }}
    >
      {fieldConfigs.map((config, index) => (
        <InlineEditableInput
          autoFocus={isEditing && index === 0}
          error={errorByField[config.field]}
          isFocused={focusedField === config.field}
          isSaving={savingByField[config.field]}
          key={config.field}
          label={config.placeholder}
          maxLength={config.maxLength}
          onBlur={() => handleBlur(config.field)}
          onChange={(value) => updateField(config.field, value)}
          onFocus={() => setFocusedField(config.field)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
              closeAndRestoreFocus();
            } else if (event.key === "Escape") {
              resetField(config.field);
              closeAndRestoreFocus();
            }
          }}
          showCounter
          size="md"
          value={values[config.field]}
        />
      ))}
    </Stack>
  );
}

/**
 * Name fields that own their local state and save on blur, so typing never re-renders the page.
 *
 * From `sm` up the three fields sit in one row. A phone shows the full name as one line of text.
 * A tap opens the three fields below each other with visible labels.
 */
export function ContactNameFields({
  personId,
  initialFirstName,
  initialMiddleName,
  initialLastName,
  isMyselfContact,
}: ContactNameFieldsProps) {
  const { nameFieldConfigs, nameFieldValidationSchemas, copy } = useContactIdentityFieldConfigs();
  const names = usePersonNameFields(personId, {
    copy,
    fieldConfigs: nameFieldConfigs,
    initialValues: {
      firstName: initialFirstName,
      lastName: initialLastName,
      middleName: initialMiddleName,
    },
    isMyselfContact,
    nameFieldValidationSchemas,
  });
  const { values, focusedField, savingByField, setFocusedField, updateField, handleBlur } = names;
  const [hoveredField, setHoveredField] = useState<NameField | null>(null);

  return (
    <>
      <Group dir="auto" gap="xs" grow visibleFrom="sm" wrap="nowrap">
        {nameFieldConfigs.map((config) => (
          <InlineEditableInput
            aria-label={config.placeholder}
            fw="bold"
            isFocused={focusedField === config.field}
            isSaving={savingByField[config.field]}
            key={config.field}
            maxLength={config.maxLength}
            onBlur={() => handleBlur(config.field)}
            onChange={(value) => updateField(config.field, value)}
            onFocus={() => setFocusedField(config.field)}
            onMouseEnter={() => setHoveredField(config.field)}
            onMouseLeave={() => setHoveredField(null)}
            placeholder={
              focusedField === config.field || hoveredField === config.field
                ? config.placeholder
                : ""
            }
            showCounter
            size="lg"
            value={values[config.field]}
          />
        ))}
      </Group>
      <Box hiddenFrom="sm">
        <PhoneNameFields
          fallbackName={copy.contactNameFallback}
          fieldConfigs={nameFieldConfigs}
          names={names}
        />
      </Box>
    </>
  );
}
