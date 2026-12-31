// biome-ignore-all lint/nursery/useReactCompiler: focus moves through a ref after a create
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { getRandomExampleName } from "@bondery/helpers/name";
import {
  characterCountSection,
  ModalFooter,
  PHONE_MEDIA_QUERY,
  successNotificationTemplate,
} from "@bondery/mantine-next";
import { CONTACT_FIELD_MAX_LENGTHS, type Contact, type ContactSelectable } from "@bondery/schemas";
import { Alert, Button, Group, Stack, TextInput } from "@mantine/core";
import { schemaResolver, useForm } from "@mantine/form";
import { useMediaQuery } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle, IconPlus, IconUserPlus } from "@tabler/icons-react";
import { cn } from "cn";
import { useRef, useState } from "react";
import { EditablePhoto } from "@/components/photo/EditablePhoto";
import { contactFieldStyles } from "@/components/shared/contact-fields/contactFieldStyles";
import {
  useCommonTranslations,
  useContactInfoTranslations,
  usePeoplePageTranslations,
  useSocialsTranslations,
  useValidationTranslations,
} from "@/lib/i18n/generated/hooks";
import { optimisticPersonDocumentTitle } from "@/lib/metadata/optimisticTitles";
import { useNavigateWithTitle } from "@/lib/metadata/useNavigateWithTitle";
import { rememberCreatedContactForModal, useCreateMore, useModalDismiss } from "@/lib/modals";
import { routePerson } from "@/lib/navigation/route/person";
import { useDefaultPhonePrefix } from "@/lib/phone/useDefaultPhonePrefix";
import classes from "./addContact.module.css";
import {
  type AddContactFormValues,
  getAddContactDraft,
  updateAddContactDraft,
} from "./addContactDraft";
import { createAddContactSchema, detailPath } from "./addContactSchema";
import { ContactDetailField } from "./ContactDetailField";
import {
  type ContactDetail,
  type ContactDetailKind,
  canAddDetail,
  createDetail,
  getDetailError,
  resolveLink,
} from "./contactDetails";
import { usePhotoDraft } from "./usePhotoDraft";
import { useSaveNewContact } from "./useSaveNewContact";

const PHOTO_SIZE = 64;
const EMPTY_VALUES: AddContactFormValues = { details: [], fullName: "" };

const styles = {
  add: classes["add"] ?? "",
};

function toContactSelectable(contact: Contact): ContactSelectable {
  return {
    avatar: contact.avatar,
    firstName: contact.firstName,
    headline: contact.headline,
    id: contact.id,
    lastName: contact.lastName,
    location: contact.location,
    middleName: contact.middleName,
    myself: contact.myself,
  };
}

export interface AddContactFormProps {
  modalId: string;
  onCreated?: (contact: Contact) => void;
  parentModalId?: string;
  repeatable?: boolean;
}

export function AddContactForm({
  modalId,
  onCreated,
  parentModalId,
  repeatable = true,
}: AddContactFormProps) {
  const { navigateWithTitle } = useNavigateWithTitle();
  const t = usePeoplePageTranslations();
  const tCommon = useCommonTranslations();
  const tContactInfo = useContactInfoTranslations();
  const tSocials = useSocialsTranslations();
  const tValidation = useValidationTranslations();
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY, false, { getInitialValueInEffect: false });
  const defaultPrefix = useDefaultPhonePrefix();

  const [draft] = useState(() => getAddContactDraft(modalId));
  const [exampleName] = useState(getRandomExampleName);
  const [isNameFocused, setIsNameFocused] = useState(false);
  const [newDetailId, setNewDetailId] = useState<string | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement>(null);

  const {
    finishSaving,
    isSaving: isSubmitting,
    save,
    saveError,
  } = useSaveNewContact(defaultPrefix);
  const { choosePhoto, fitFile, photo, setPhoto } = usePhotoDraft(modalId);
  const { createMore, setCreateMore } = useCreateMore({
    enabled: repeatable,
    initialValue: draft.createMore,
  });
  const { closeModal } = useModalDismiss(modalId, isSubmitting);

  const detailMessages = {
    email: tValidation("email.invalid"),
    linkTaken: tCommon("errors.api.validation_error"),
    phone: tCommon("errors.api.validation_error"),
    website: tSocials("InvalidWebsiteUrl"),
  };
  const schema = createAddContactSchema(defaultPrefix, detailMessages);
  const form = useForm<AddContactFormValues>({
    initialValues: draft.values,
    mode: "controlled",
    onValuesChange: (values) => updateAddContactDraft(modalId, { values }),
    validate: schemaResolver(schema, { sync: true }),
  });
  const { details, fullName } = form.values;
  const canSubmit = schema.safeParse(form.values).success;

  const addDetail = (kind: ContactDetailKind) => {
    const empty = details.find((item) => item.kind === kind && !item.value.trim());
    if (empty) {
      document.querySelector<HTMLInputElement>(`#${empty.id}`)?.focus();
      return;
    }
    const detail = createDetail(kind, details);
    setNewDetailId(detail.id);
    form.insertListItem("details", detail);
  };

  const handleDetailBlur = (index: number) => {
    setNewDetailId(null);
    const current = form.getValues().details;
    const detail = current[index];
    if (!detail) {
      return;
    }
    const resolved = detail.kind === "link" ? resolveLink(detail) : detail;
    if (resolved !== detail) {
      form.setFieldValue(detailPath(index), resolved);
    }
    const error = getDetailError(resolved, current, defaultPrefix);
    form.setFieldError(`${detailPath(index)}.value`, error ? detailMessages[error] : null);
  };

  const openPerson = (contact: Contact) =>
    navigateWithTitle(routePerson(contact.id), optimisticPersonDocumentTitle(contact));

  const startNext = (contact: Contact, name: string) => {
    notifications.show(
      successNotificationTemplate({
        action: { label: tCommon("actions.viewPerson"), onClick: () => openPerson(contact) },
        reason: "elsewhere",
        title: t("AddContactModal.CreatedTitle", { name }),
      }),
    );
    form.setValues(EMPTY_VALUES);
    form.clearErrors();
    setPhoto(null);
    finishSaving();
    queueMicrotask(() => fullNameInputRef.current?.focus());
  };

  const finish = (contact: Contact) => {
    if (parentModalId) {
      rememberCreatedContactForModal(parentModalId, toContactSelectable(contact));
    }
    closeModal();
    if (onCreated || parentModalId) {
      onCreated?.(contact);
      return;
    }
    openPerson(contact);
  };

  const handleSubmit = async (values: AddContactFormValues) => {
    const contact = await save(values, photo?.file ?? null);
    if (!contact) {
      return;
    }
    if (repeatable && createMore) {
      startNext(contact, values.fullName.trim());
      return;
    }
    finish(contact);
  };

  const addButtons: { kind: ContactDetailKind; label: string }[] = [
    { kind: "phone", label: tSocials("AriaPhone") },
    { kind: "email", label: tSocials("AriaEmail") },
    { kind: "link", label: t("AddContactModal.Link") },
  ];

  return (
    <form noValidate onSubmit={form.onSubmit(handleSubmit)}>
      <Stack>
        <Group gap="md" wrap="nowrap">
          <EditablePhoto
            disabled={isSubmitting}
            name={fullName.trim()}
            onAdjust={() => {
              if (photo) {
                detachPromise(fitFile(photo.source));
              }
            }}
            onFileDrop={(file) => detachPromise(fitFile(file))}
            onRemove={() => setPhoto(null)}
            onUpload={choosePhoto}
            photoUrl={photo?.previewUrl ?? null}
            size={PHOTO_SIZE}
          />
          <TextInput
            // No visible label or asterisk: the title and the photo already say what goes here.
            aria-label={t("AddContactModal.FullNameInput")}
            key={form.key("fullName")}
            maxLength={CONTACT_FIELD_MAX_LENGTHS.fullName}
            placeholder={`${exampleName.firstName} ${exampleName.lastName}`}
            required
            {...form.getInputProps("fullName")}
            autoFocus={!draft.values.fullName}
            className={cn(contactFieldStyles.grow, contactFieldStyles.touch)}
            data-autofocus={!draft.values.fullName || undefined}
            disabled={isSubmitting}
            onBlur={() => setIsNameFocused(false)}
            onFocus={() => setIsNameFocused(true)}
            ref={fullNameInputRef}
            {...(isNameFocused
              ? characterCountSection(fullName.length, CONTACT_FIELD_MAX_LENGTHS.fullName)
              : {})}
          />
        </Group>

        {details.map((detail, index) => (
          <ContactDetailField
            autoFocus={detail.id === newDetailId}
            defaultPrefix={defaultPrefix}
            detail={detail}
            details={details}
            disabled={isSubmitting}
            error={form.errors[`${detailPath(index)}.value`]}
            key={detail.id}
            onBlur={() => handleDetailBlur(index)}
            onChange={(changes) => {
              form.setFieldValue(
                detailPath(index),
                // A field only sends changes for its own kind of detail.
                (current: ContactDetail) => ({ ...current, ...changes }) as ContactDetail,
              );
              form.clearFieldError(`${detailPath(index)}.value`);
            }}
            onRemove={() => form.removeListItem("details", index)}
          />
        ))}

        <div className={cn(styles.add, contactFieldStyles.touch)}>
          {addButtons.map(({ kind, label }) => (
            <Button
              aria-label={`${tContactInfo("Add")}: ${label}`}
              disabled={isSubmitting || !canAddDetail(details, kind)}
              key={kind}
              leftSection={<IconPlus size={16} />}
              onClick={() => addDetail(kind)}
              radius="xl"
              size="sm"
              type="button"
              variant="default"
            >
              {label}
            </Button>
          ))}
        </div>

        {saveError ? (
          <Alert
            color="red"
            icon={<IconAlertCircle size={20} />}
            role="alert"
            title={saveError.title}
          >
            {saveError.reason}
          </Alert>
        ) : null}

        <ModalFooter
          actionDisabled={isSubmitting || !canSubmit}
          actionLabel={t("AddContactModal.Create")}
          actionLeftSection={!isSubmitting ? <IconUserPlus size={16} /> : undefined}
          actionLoading={isSubmitting}
          actionType="submit"
          {...(isPhone
            ? {}
            : {
                cancelDisabled: isSubmitting,
                cancelLabel: t("AddContactModal.Cancel"),
                onCancel: closeModal,
              })}
          {...(repeatable
            ? {
                createMoreAriaDescription: tCommon("a11y.createMore"),
                createMoreChecked: createMore,
                createMoreDisabled: isSubmitting,
                createMoreLabel: tCommon("actions.createMore"),
                onCreateMoreChange: (checked: boolean) => {
                  updateAddContactDraft(modalId, { createMore: checked });
                  setCreateMore(checked);
                },
              }
            : {})}
        />
      </Stack>
    </form>
  );
}
