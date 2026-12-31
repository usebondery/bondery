"use client";

import { PHONE_MEDIA_QUERY } from "@bondery/mantine-next";
import { Card, Group, Stack } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import type { ReactNode } from "react";
import { contactFieldStyles } from "@/components/shared/contact-fields/contactFieldStyles";
import { ContactTypePicker, type ContactTypePickerOption } from "./ContactTypePicker";

interface ContactEntryRowProps {
  /** The phone or email input. It takes the space that is left. */
  field: ReactNode;
  isDisabled?: boolean;
  isPreferred?: boolean;
  /** The button in front: call, send an email, or add. */
  leading: ReactNode;
  menu?: ReactNode;
  onTypeChange: (type: string) => void;
  type: string;
  typeLabel: string;
  typeOptions: ContactTypePickerOption[];
}

/**
 * One phone number or email address with its type and actions. On a phone the input has its own line,
 * and its buttons follow below. The two layouts differ in DOM order, so the focus order matches.
 */
export function ContactEntryRow({
  field,
  isDisabled,
  isPreferred,
  leading,
  menu,
  onTypeChange,
  type,
  typeLabel,
  typeOptions,
}: ContactEntryRowProps) {
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY, false, { getInitialValueInEffect: false });

  const typePicker = (
    <div className={contactFieldStyles.touch} style={{ flex: isPhone ? "1 1 0" : "0 0 110px" }}>
      <ContactTypePicker
        ariaLabel={typeLabel}
        disabled={isDisabled}
        onChange={onTypeChange}
        options={typeOptions}
        value={type}
      />
    </div>
  );

  return (
    <Card
      p="sm"
      radius="md"
      style={{ borderColor: isPreferred ? "var(--mantine-color-orange-6)" : undefined }}
      withBorder
    >
      {isPhone ? (
        <Stack gap="xs">
          <Group wrap="nowrap">{field}</Group>
          <Group gap="xs" wrap="nowrap">
            {leading}
            {typePicker}
            {menu}
          </Group>
        </Stack>
      ) : (
        <Group align="center" gap="xs" wrap="nowrap">
          {leading}
          {field}
          {typePicker}
          {menu}
        </Group>
      )}
    </Card>
  );
}
