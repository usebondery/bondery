"use client";

import { buttonSectionWidth, InputButtons } from "@bondery/mantine-next";
import { Input } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { cn } from "cn";
import { type ReactNode, useState } from "react";
import { contactFieldStyles } from "@/components/shared/contact-fields/contactFieldStyles";
import { EmailField } from "@/components/shared/contact-fields/EmailField";
import { OutsideInputWrapper } from "@/components/shared/contact-fields/OutsideInputWrapper";
import { PhoneField } from "@/components/shared/contact-fields/PhoneField";
import {
  useContactInfoTranslations,
  usePeoplePageTranslations,
  useSocialsTranslations,
} from "@/lib/i18n/generated/hooks";
import classes from "./addContact.module.css";
import {
  type ContactDetail,
  isPhoneNetwork,
  type LinkDetail,
  resolveLink,
  switchNetwork,
} from "./contactDetails";
import { LinkNetworkPicker } from "./LinkNetworkPicker";

const styles = {
  handle: classes["handle"] ?? "",
  link: classes["link"] ?? "",
  network: classes["network"] ?? "",
  number: classes["number"] ?? "",
};

interface FieldProps {
  autoFocus: boolean;
  disabled: boolean;
  hasError: boolean;
  onBlur: () => void;
  rightSection: ReactNode;
}

interface LinkFieldProps extends FieldProps {
  defaultPrefix: string;
  link: LinkDetail;
  onChange: (changes: Partial<LinkDetail>) => void;
}

function LinkField({
  autoFocus,
  defaultPrefix,
  hasError,
  link,
  onChange,
  ...fieldProps
}: LinkFieldProps) {
  const tSocials = useSocialsTranslations();
  // Each network has its own field. After a change of the network, the new field takes the focus.
  const [hasChanged, setHasChanged] = useState(false);
  const placeholders = {
    facebook: tSocials("FacebookPlaceholder"),
    instagram: tSocials("InstagramPlaceholder"),
    linkedin: tSocials("LinkedInPlaceholder"),
    website: tSocials("WebsitePlaceholder"),
  };

  const handlePastedText = (raw: string) => {
    const resolved = resolveLink(link, raw);
    if (resolved.network === link.network && resolved.value === raw) {
      return false;
    }
    setHasChanged(true);
    onChange(resolved);
    return true;
  };

  return (
    <div className={cn(styles.link, contactFieldStyles.touch)}>
      {/* The label and the error of the surrounding Input.Wrapper belong to the text field. */}
      <OutsideInputWrapper>
        <LinkNetworkPicker
          className={styles.network}
          disabled={fieldProps.disabled}
          onChange={(network) => {
            setHasChanged(true);
            onChange(switchNetwork(link, network));
          }}
          value={link.network}
        />
      </OutsideInputWrapper>
      {isPhoneNetwork(link.network) ? (
        <div className={styles.number}>
          <PhoneField
            key={link.network}
            {...fieldProps}
            autoFocus={autoFocus || hasChanged}
            hasError={hasError}
            onNumberChange={onChange}
            onPaste={handlePastedText}
            onPrefixChange={(prefix) => onChange({ prefix })}
            prefix={link.prefix || defaultPrefix}
            value={link.value}
          />
        </div>
      ) : (
        <Input
          key={link.network}
          {...fieldProps}
          autoCapitalize="none"
          autoComplete="off"
          autoFocus={autoFocus || hasChanged}
          className={styles.handle}
          dir="ltr"
          error={hasError}
          inputMode="url"
          maxLength={500}
          onChange={(event) => onChange({ value: event.currentTarget.value })}
          onPaste={(event) => {
            if (handlePastedText(event.clipboardData.getData("text"))) {
              event.preventDefault();
            }
          }}
          placeholder={placeholders[link.network]}
          rightSectionPointerEvents="all"
          rightSectionWidth={buttonSectionWidth(1)}
          size="sm"
          spellCheck={false}
          value={link.value}
        />
      )}
    </div>
  );
}

interface ContactDetailFieldProps {
  autoFocus: boolean;
  defaultPrefix: string;
  detail: ContactDetail;
  disabled: boolean;
  error?: ReactNode;
  onBlur: () => void;
  onChange: (changes: Partial<ContactDetail>) => void;
  onRemove: () => void;
}

/** One phone number, email address or link in the create form. The X takes the field away again. */
export function ContactDetailField({
  autoFocus,
  defaultPrefix,
  detail,
  disabled,
  error,
  onBlur,
  onChange,
  onRemove,
}: ContactDetailFieldProps) {
  const t = usePeoplePageTranslations();
  const tContactInfo = useContactInfoTranslations();
  const tSocials = useSocialsTranslations();

  const label = {
    email: tSocials("AriaEmail"),
    link: t("AddContactModal.Link"),
    phone: tSocials("AriaPhone"),
  }[detail.kind];

  const fieldProps: FieldProps = {
    autoFocus,
    disabled,
    hasError: Boolean(error),
    onBlur,
    rightSection: (
      <InputButtons
        buttons={[
          {
            disabled,
            icon: <IconX />,
            id: "remove",
            // Without this, the field blurs first and shows an error that is about to go.
            keepsInputFocus: true,
            label: `${tContactInfo("DeleteAction")}: ${label}`,
            onClick: onRemove,
          },
        ]}
      />
    ),
  };

  return (
    <Input.Wrapper error={error} id={detail.id} label={label}>
      {detail.kind === "phone" ? (
        <PhoneField
          {...fieldProps}
          onNumberChange={onChange}
          onPrefixChange={(prefix) => onChange({ prefix })}
          prefix={detail.prefix || defaultPrefix}
          value={detail.value}
        />
      ) : null}
      {detail.kind === "email" ? (
        <EmailField
          {...fieldProps}
          onChange={(value) => onChange({ value })}
          value={detail.value}
        />
      ) : null}
      {detail.kind === "link" ? (
        <LinkField
          {...fieldProps}
          defaultPrefix={defaultPrefix}
          link={detail}
          onChange={onChange}
        />
      ) : null}
    </Input.Wrapper>
  );
}
