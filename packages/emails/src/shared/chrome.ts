export const EMAIL_PREVIEW_MAX_CHARS = 90;

export function clipEmailPreview(value: string, max: number = EMAIL_PREVIEW_MAX_CHARS): string {
  const trimmed = value.replace(/\s+/gu, " ").trim();
  if (trimmed.length <= max) {
    return trimmed;
  }

  if (max <= 1) {
    return "…";
  }

  return `${trimmed.slice(0, max - 1)}…`;
}

export type EmailChromeCopy = {
  documentation: string;
  help: string;
  internalNote: string;
  logoAlt: string;
  manageNotifications: string;
  support: string;
};

export const defaultEmailChromeCopy: EmailChromeCopy = {
  documentation: "documentation",
  help: "Need help? Visit {{support}} or read our {{documentation}}.",
  internalNote: "Internal ops · not sent to the customer",
  logoAlt: "Bondery",
  manageNotifications: "Manage these notifications in Bondery",
  support: "support",
};

/** One image per name: `apps/webapp/public/email/<name>.png`, drawn in `@bondery/branding`. */
export const EMAIL_ICON_NAMES = [
  "account-deleted",
  "feedback",
  "reminder",
  "shared-contact",
  "sign-in-link",
  "trial-ending",
  "welcome",
] as const;

export type EmailIconName = (typeof EMAIL_ICON_NAMES)[number];

export type EmailDocumentProps = {
  chrome?: EmailChromeCopy;
  dir?: "ltr" | "rtl";
  /** Origin of the web app, which serves the images of the email. */
  imageOrigin?: string;
  lang?: string;
  /** Settings URL for product mail the user can turn off (reminder digest). */
  manageNotificationsUrl?: string;
  showHelp?: boolean;
  /**
   * Legal name + registered address. Default false (transactional).
   * Set true only for marketing / promotional mail.
   */
  showLegalEntity?: boolean;
  title?: string;
  websiteUrl?: string;
};

export const DEFAULT_WEBSITE_URL = "https://usebondery.com";
export const DEFAULT_APP_URL = "https://app.usebondery.com";
