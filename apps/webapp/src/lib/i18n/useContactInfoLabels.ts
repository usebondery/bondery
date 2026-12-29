"use client";

import type { ContactInfoLabels } from "@/lib/contacts/contact-info-labels";
import {
  useCommonTranslations,
  useContactInfoTranslations,
  useValidationTranslations,
} from "@/lib/i18n/generated/hooks";

export function useContactInfoLabels(): ContactInfoLabels {
  const t = useContactInfoTranslations();
  const tCommon = useCommonTranslations();
  const tVal = useValidationTranslations("email");

  return {
    addEmail: t("AddEmail"),
    addPhone: t("AddPhone"),
    callAction: t("CallAction"),
    copyAction: t("CopyAction"),
    copyFailedDescription: tCommon("feedback.copyFailedDescription"),
    copySuccessTitle: t("CopySuccessTitle"),
    deleteAction: t("DeleteAction"),
    emailActionsAriaLabel: t("EmailActionsAriaLabel"),
    emailAddresses: t("EmailAddresses"),
    emailCopiedMessage: t("EmailCopiedMessage"),
    emailCopyFailedTitle: t("EmailCopyFailedTitle"),
    emailPlaceholder: t("EmailPlaceholder"),
    invalidEmailMessage: tVal("invalid"),
    invalidEmailTitle: tVal("invalidTitle"),
    phoneActionsAriaLabel: t("PhoneActionsAriaLabel"),
    phoneCopiedMessage: t("PhoneCopiedMessage"),
    phoneCopyFailedTitle: t("PhoneCopyFailedTitle"),
    phoneNumbers: t("PhoneNumbers"),
    phonePlaceholder: t("PhonePlaceholder"),
    phonePrefixAriaLabel: t("PhonePrefixAccessibilityLabel"),
    sendEmailAction: t("SendEmailAction"),
    sendSmsAction: t("SendSmsAction"),
    setAsPreferred: t("SetAsPreferred"),
    title: t("Title"),
    typeHome: t("TypeHome"),
    typeLabel: t("TypeLabel"),
    typeMobile: t("TypeMobile"),
    typeWork: t("TypeWork"),
  };
}
