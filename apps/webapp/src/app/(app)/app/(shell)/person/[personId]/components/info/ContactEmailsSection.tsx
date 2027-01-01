// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { ActionIconButton, ActionIconLink, errorNotificationTemplate } from "@bondery/mantine-next";
import {
  type ContactType,
  type EmailEntry,
  firstZodErrorMessage,
  replaceEmailsSchema,
} from "@bondery/schemas";
import { Loader, Menu, Stack, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCopy,
  IconDotsVertical,
  IconMail,
  IconMailSpark,
  IconPlus,
  IconStar,
  IconTrash,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { contactFieldStyles } from "@/components/shared/contact-fields/contactFieldStyles";
import { EmailField } from "@/components/shared/contact-fields/EmailField";
import { copyWithNotification } from "@/lib/clipboard/copyWithNotification";
import type { ContactInfoLabels } from "@/lib/contacts/contact-info-labels";
import { createDraftEmail, MAX_EMAIL_ENTRIES } from "../../utils/contactInfoUtils";
import { ContactEntryRow } from "./ContactEntryRow";
import type { ContactTypePickerOption } from "./ContactTypePicker";

interface ContactEmailsSectionProps {
  emails: EmailEntry[];
  emailTypeOptions: ContactTypePickerOption[];
  labels: ContactInfoLabels;
  onEmailsChange: (emails: EmailEntry[]) => void;
  onSave: (payload?: { emails?: EmailEntry[] }) => void;
  savingField: string | null;
  showSchemaNotification: (message?: string) => void;
}

export function ContactEmailsSection({
  emails,
  savingField,
  onEmailsChange,
  onSave,
  labels: text,
  emailTypeOptions,
  showSchemaNotification,
}: ContactEmailsSectionProps) {
  const [draftEmail, setDraftEmail] = useState<EmailEntry>(createDraftEmail());
  const [localEmails, setLocalEmails] = useState<EmailEntry[]>(emails);

  useEffect(() => {
    setLocalEmails(emails);
  }, [emails]);

  const isEmailLimitReached = localEmails.length >= MAX_EMAIL_ENTRIES;

  const showInvalidEmailNotification = () => {
    notifications.show(
      errorNotificationTemplate({
        description: text.invalidEmailMessage,
        title: text.invalidEmailTitle,
      }),
    );
  };

  const persistEmails = (nextEmails: EmailEntry[]) => {
    const parsed = replaceEmailsSchema.safeParse(nextEmails);
    if (!parsed.success) {
      showSchemaNotification(firstZodErrorMessage(parsed.error));
      return;
    }

    setLocalEmails(parsed.data);
    onEmailsChange(parsed.data);
    onSave({ emails: parsed.data });
  };

  const saveCurrentEmails = () => {
    const parsed = replaceEmailsSchema.safeParse(localEmails);
    if (!parsed.success) {
      showSchemaNotification(firstZodErrorMessage(parsed.error));
      return;
    }

    onEmailsChange(parsed.data);
    onSave({ emails: parsed.data });
  };

  const handleCommitDraftEmail = () => {
    const nextValue = draftEmail.value.trim();
    if (!nextValue || isEmailLimitReached) {
      return;
    }

    if (
      !replaceEmailsSchema.safeParse([
        ...localEmails,
        { ...draftEmail, preferred: localEmails.length === 0, value: nextValue },
      ]).success
    ) {
      showInvalidEmailNotification();
      return;
    }

    const nextEmail: EmailEntry = {
      ...draftEmail,
      preferred: localEmails.length === 0,
      value: nextValue,
    };

    const nextEmails = [...localEmails, nextEmail];
    persistEmails(nextEmails);
    setDraftEmail(createDraftEmail());
  };

  const handleRemoveEmail = (index: number) => {
    const removedWasPreferred = localEmails[index]?.preferred;
    const remaining = localEmails.filter((_, i) => i !== index);
    const newEmails =
      removedWasPreferred && remaining.length > 0
        ? remaining.map((email, i) => (i === 0 ? { ...email, preferred: true } : email))
        : remaining;
    persistEmails(newEmails);
  };

  const handleEmailChange = (index: number, value: string) => {
    setLocalEmails(localEmails.map((email, i) => (i === index ? { ...email, value } : email)));
  };

  const handleEmailTypeChange = (index: number, type: ContactType) => {
    persistEmails(localEmails.map((email, i) => (i === index ? { ...email, type } : email)));
  };

  const handleEmailPreferredChange = (index: number) => {
    const newEmails = localEmails.map((email, i) => ({
      ...email,
      preferred: i === index,
    }));
    persistEmails(newEmails);
  };

  return (
    <Stack gap="sm" style={{ flex: "1 1 0", minWidth: 0 }}>
      {localEmails.map((email, index) => (
        <ContactEntryRow
          field={
            <EmailField
              aria-label={text.emailPlaceholder}
              disabled={savingField === "emails"}
              onBlur={saveCurrentEmails}
              onChange={(value) => handleEmailChange(index, value)}
              onEnter={saveCurrentEmails}
              placeholder={text.emailPlaceholder}
              rightSection={savingField === "emails" ? <Loader size="xs" /> : null}
              value={email.value}
            />
          }
          isPreferred={email.preferred}
          // biome-ignore lint/suspicious/noArrayIndexKey: a key from the value would remount the input on each keystroke.
          key={index}
          leading={
            <ActionIconLink
              ariaLabel={text.emailAddresses}
              className={contactFieldStyles.touchIcon}
              color={email.preferred ? "orange" : "red"}
              disabled={!email.value}
              href={email.value ? `mailto:${email.value}` : undefined}
              icon={email.preferred ? <IconMailSpark /> : <IconMail />}
              variant="light"
            />
          }
          menu={
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIconButton
                  aria-label={text.emailActionsAriaLabel}
                  className={contactFieldStyles.touchIcon}
                  disabled={savingField === "emails"}
                  icon={<IconDotsVertical />}
                  variant="subtle"
                />
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item
                  disabled={!email.value}
                  leftSection={<IconMail size={14} />}
                  onClick={() => {
                    if (typeof window !== "undefined" && email.value) {
                      window.location.href = `mailto:${email.value}`;
                    }
                  }}
                >
                  {text.sendEmailAction}
                </Menu.Item>
                <Menu.Item
                  disabled={!email.value}
                  leftSection={<IconCopy size={14} />}
                  onClick={() => {
                    detachPromise(
                      copyWithNotification({
                        errorDescription: text.copyFailedDescription,
                        errorTitle: text.emailCopyFailedTitle,
                        successTitle: text.emailCopiedMessage,
                        text: email.value || "",
                      }),
                    );
                  }}
                >
                  {text.copyAction}
                </Menu.Item>
                <Menu.Item
                  disabled={email.preferred}
                  leftSection={<IconStar size={14} />}
                  onClick={() => handleEmailPreferredChange(index)}
                >
                  {text.setAsPreferred}
                </Menu.Item>
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={14} />}
                  onClick={() => handleRemoveEmail(index)}
                >
                  {text.deleteAction}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          }
          onTypeChange={(type) => handleEmailTypeChange(index, type as ContactType)}
          type={email.type}
          typeLabel={text.typeLabel}
          typeOptions={emailTypeOptions}
        />
      ))}

      {!isEmailLimitReached ? (
        <ContactEntryRow
          field={
            <EmailField
              aria-label={text.emailPlaceholder}
              disabled={savingField === "emails"}
              onBlur={handleCommitDraftEmail}
              onChange={(value) => setDraftEmail((previous) => ({ ...previous, value }))}
              onEnter={handleCommitDraftEmail}
              placeholder={text.emailPlaceholder}
              value={draftEmail.value}
            />
          }
          isDisabled={savingField === "emails"}
          leading={
            <Tooltip label={text.addEmail}>
              <ActionIconButton
                aria-label={text.addEmail}
                className={contactFieldStyles.touchIcon}
                color="green"
                disabled={savingField === "emails"}
                icon={<IconPlus />}
                onClick={handleCommitDraftEmail}
                variant="light"
              />
            </Tooltip>
          }
          onTypeChange={(type) =>
            setDraftEmail((previous) => ({ ...previous, type: type as ContactType }))
          }
          type={draftEmail.type}
          typeLabel={text.typeLabel}
          typeOptions={emailTypeOptions}
        />
      ) : null}
    </Stack>
  );
}
