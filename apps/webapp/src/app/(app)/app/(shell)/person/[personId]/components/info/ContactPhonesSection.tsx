// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { ActionIconButton, ActionIconLink } from "@bondery/mantine-next";
import {
  firstZodErrorMessage,
  type PhoneEntry,
  type PhoneType,
  replacePhonesSchema,
} from "@bondery/schemas";
import { Loader, Menu, Stack, Tooltip } from "@mantine/core";
import {
  IconCopy,
  IconDotsVertical,
  IconMessage,
  IconPhone,
  IconPhoneSpark,
  IconPlus,
  IconStar,
  IconTrash,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { contactFieldStyles } from "@/components/shared/contact-fields/contactFieldStyles";
import { PhoneField } from "@/components/shared/contact-fields/PhoneField";
import { copyWithNotification } from "@/lib/clipboard/copyWithNotification";
import type { ContactInfoLabels } from "@/lib/contacts/contact-info-labels";
import { useDefaultPhonePrefix } from "@/lib/phone/useDefaultPhonePrefix";
import { createDraftPhone, MAX_PHONE_ENTRIES } from "../../utils/contactInfoUtils";
import { ContactEntryRow } from "./ContactEntryRow";
import type { ContactTypePickerOption } from "./ContactTypePicker";

interface ContactPhonesSectionProps {
  labels: ContactInfoLabels;
  onPhonesChange: (phones: PhoneEntry[]) => void;
  onSave: (payload?: { phones?: PhoneEntry[] }) => void;
  phones: PhoneEntry[];
  phoneTypeOptions: ContactTypePickerOption[];
  savingField: string | null;
  showSchemaNotification: (message?: string) => void;
}

export function ContactPhonesSection({
  phones,
  savingField,
  onPhonesChange,
  onSave,
  labels: text,
  phoneTypeOptions,
  showSchemaNotification,
}: ContactPhonesSectionProps) {
  const defaultPrefix = useDefaultPhonePrefix();
  const [draftPhone, setDraftPhone] = useState<PhoneEntry>(createDraftPhone());
  const [localPhones, setLocalPhones] = useState<PhoneEntry[]>(phones);

  useEffect(() => {
    setLocalPhones(phones);
  }, [phones]);

  const isPhoneLimitReached = localPhones.length >= MAX_PHONE_ENTRIES;

  const persistPhones = (nextPhones: PhoneEntry[]) => {
    const parsed = replacePhonesSchema.safeParse(nextPhones);
    if (!parsed.success) {
      showSchemaNotification(firstZodErrorMessage(parsed.error));
      return;
    }
    setLocalPhones(parsed.data);
    onPhonesChange(parsed.data);
    onSave({ phones: parsed.data });
  };

  const saveCurrentPhones = () => {
    const parsed = replacePhonesSchema.safeParse(localPhones);
    if (!parsed.success) {
      showSchemaNotification(firstZodErrorMessage(parsed.error));
      return;
    }
    onPhonesChange(parsed.data);
    onSave({ phones: parsed.data });
  };

  const handleCommitDraftPhone = () => {
    const nextValue = draftPhone.value.trim();
    if (!nextValue || isPhoneLimitReached) {
      return;
    }

    const nextPhone: PhoneEntry = {
      ...draftPhone,
      preferred: localPhones.length === 0,
      prefix: draftPhone.prefix || defaultPrefix,
      value: nextValue,
    };

    const nextPhones = [...localPhones, nextPhone];
    persistPhones(nextPhones);
    setDraftPhone(createDraftPhone());
  };

  const handleRemovePhone = (index: number) => {
    const removedWasPreferred = localPhones[index]?.preferred;
    const remaining = localPhones.filter((_, i) => i !== index);
    const newPhones =
      removedWasPreferred && remaining.length > 0
        ? remaining.map((phone, i) => (i === 0 ? { ...phone, preferred: true } : phone))
        : remaining;
    persistPhones(newPhones);
  };

  const handlePhoneChange = (index: number, changes: Partial<PhoneEntry>) => {
    setLocalPhones((current) =>
      current.map((phone, i) => (i === index ? { ...phone, ...changes } : phone)),
    );
  };

  const handleDraftPhoneChange = (changes: Partial<PhoneEntry>) => {
    setDraftPhone((previous) => ({ ...previous, ...changes }));
  };

  const handlePhonePrefixChange = (index: number, prefix: string) => {
    persistPhones(localPhones.map((phone, i) => (i === index ? { ...phone, prefix } : phone)));
  };

  const handlePhoneTypeChange = (index: number, type: PhoneType) => {
    persistPhones(localPhones.map((phone, i) => (i === index ? { ...phone, type } : phone)));
  };

  const handlePhonePreferredChange = (index: number) => {
    const newPhones = localPhones.map((phone, i) => ({
      ...phone,
      preferred: i === index,
    }));
    persistPhones(newPhones);
  };

  return (
    <Stack gap="sm" style={{ flex: "1 1 0", minWidth: 0 }}>
      {localPhones.map((phone, index) => (
        <ContactEntryRow
          field={
            <PhoneField
              aria-label={text.phonePlaceholder}
              disabled={savingField === "phones"}
              onBlur={saveCurrentPhones}
              onEnter={saveCurrentPhones}
              onNumberChange={(changes) => handlePhoneChange(index, changes)}
              onPrefixChange={(prefix) => handlePhonePrefixChange(index, prefix)}
              placeholder={text.phonePlaceholder}
              prefix={phone.prefix || defaultPrefix}
              rightSection={savingField === "phones" ? <Loader size="xs" /> : null}
              value={phone.value}
            />
          }
          isPreferred={phone.preferred}
          // biome-ignore lint/suspicious/noArrayIndexKey: a key from the value would remount the input on each keystroke.
          key={index}
          leading={
            <ActionIconLink
              ariaLabel={text.phoneNumbers}
              className={contactFieldStyles.touchIcon}
              color={phone.preferred ? "orange" : "blue"}
              disabled={!phone.value}
              href={phone.prefix && phone.value ? `tel:${phone.prefix}${phone.value}` : undefined}
              icon={phone.preferred ? <IconPhoneSpark /> : <IconPhone />}
              variant="light"
            />
          }
          menu={
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIconButton
                  aria-label={text.phoneActionsAriaLabel}
                  className={contactFieldStyles.touchIcon}
                  disabled={savingField === "phones"}
                  icon={<IconDotsVertical />}
                  variant="subtle"
                />
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item
                  disabled={!phone.value}
                  leftSection={<IconPhone size={14} />}
                  onClick={() => {
                    if (typeof window !== "undefined" && phone.value) {
                      window.location.href = `tel:${phone.prefix}${phone.value}`;
                    }
                  }}
                >
                  {text.callAction}
                </Menu.Item>
                <Menu.Item
                  disabled={!phone.value}
                  leftSection={<IconMessage size={14} />}
                  onClick={() => {
                    if (typeof window !== "undefined" && phone.value) {
                      window.location.href = `sms:${phone.prefix}${phone.value}`;
                    }
                  }}
                >
                  {text.sendSmsAction}
                </Menu.Item>
                <Menu.Item
                  disabled={!phone.value}
                  leftSection={<IconCopy size={14} />}
                  onClick={() => {
                    detachPromise(
                      copyWithNotification({
                        errorDescription: text.copyFailedDescription,
                        errorTitle: text.phoneCopyFailedTitle,
                        successTitle: text.phoneCopiedMessage,
                        text: `${phone.prefix || ""}${phone.value || ""}`,
                      }),
                    );
                  }}
                >
                  {text.copyAction}
                </Menu.Item>
                <Menu.Item
                  disabled={phone.preferred}
                  leftSection={<IconStar size={14} />}
                  onClick={() => handlePhonePreferredChange(index)}
                >
                  {text.setAsPreferred}
                </Menu.Item>
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={14} />}
                  onClick={() => handleRemovePhone(index)}
                >
                  {text.deleteAction}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          }
          onTypeChange={(type) => handlePhoneTypeChange(index, type as PhoneType)}
          type={phone.type}
          typeLabel={text.typeLabel}
          typeOptions={phoneTypeOptions}
        />
      ))}

      {!isPhoneLimitReached ? (
        <ContactEntryRow
          field={
            <PhoneField
              aria-label={text.phonePlaceholder}
              disabled={savingField === "phones"}
              onBlur={handleCommitDraftPhone}
              onEnter={handleCommitDraftPhone}
              onNumberChange={handleDraftPhoneChange}
              onPrefixChange={(prefix) => handleDraftPhoneChange({ prefix })}
              placeholder={text.phonePlaceholder}
              prefix={draftPhone.prefix || defaultPrefix}
              value={draftPhone.value}
            />
          }
          isDisabled={savingField === "phones"}
          leading={
            <Tooltip label={text.addPhone}>
              <ActionIconButton
                aria-label={text.addPhone}
                className={contactFieldStyles.touchIcon}
                color="green"
                disabled={savingField === "phones"}
                icon={<IconPlus />}
                onClick={handleCommitDraftPhone}
                variant="light"
              />
            </Tooltip>
          }
          onTypeChange={(type) => handleDraftPhoneChange({ type: type as PhoneType })}
          type={draftPhone.type}
          typeLabel={text.typeLabel}
          typeOptions={phoneTypeOptions}
        />
      ) : null}
    </Stack>
  );
}
