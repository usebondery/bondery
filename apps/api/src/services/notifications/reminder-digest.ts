import { createHash } from "node:crypto";
import { ReminderDigestEmail } from "@bondery/emails";
import type { ReminderDigestUser } from "@bondery/schemas";
import { intlTagForLocale, type SupportedLocale } from "@bondery/schemas/locale";
import {
  appPreferencesUrl,
  emailDocumentProps,
  resolveAppOrigin,
} from "../../lib/notifications/email-chrome.js";
import { buildReminderDigestCopy } from "../../lib/notifications/email-copy-builders.js";
import { formatEmailFrom } from "../../lib/notifications/email-from.js";
import {
  type EmailFormatContext,
  formatEmailDateFromIso,
  getPreloadedCopy,
  preloadEmailNamespaces,
  readCopyString,
} from "../../lib/notifications/email-i18n.js";
import { renderEmailParts } from "../../lib/notifications/render-email.js";
import { requireEmailConfig, sendRenderedEmail } from "../../lib/notifications/transporter.js";

let namespaceCache: ReturnType<typeof preloadEmailNamespaces> | null = null;

function reminderCopyCache(): ReturnType<typeof preloadEmailNamespaces> {
  namespaceCache ??= preloadEmailNamespaces("ReminderDigestEmail");
  return namespaceCache;
}

/**
 * How far away the occurrence is: "today", "tomorrow", "in 3 days". CLDR supplies the words and
 * the plural forms of every locale, so the catalog holds no day counts.
 */
function remainingLabelFormatter(locale: SupportedLocale): (daysRemaining: number) => string {
  const format = new Intl.RelativeTimeFormat(intlTagForLocale(locale), { numeric: "auto" });
  return (daysRemaining) => format.format(daysRemaining, "day");
}

/**
 * The same user and the same occurrences give the same `Message-ID`. A crash between the send and
 * the sent log repeats the email, and a mail client can then fold the two copies into one.
 */
function reminderMessageId(user: ReminderDigestUser, fromAddress: string): string {
  const occurrences = user.reminders
    .map((reminder) => `${reminder.personId}|${reminder.type}|${reminder.occurrenceDate}`)
    .sort((left, right) => left.localeCompare(right))
    .join("\n");
  const digest = createHash("sha256").update(`${user.userId}\n${occurrences}`).digest("hex");
  const domain = fromAddress.slice(fromAddress.lastIndexOf("@") + 1);
  return `<reminders.${digest}@${domain}>`;
}

/** Renders and sends one digest. Throws when the SMTP server does not accept it. */
export async function sendReminderDigestEmail(
  user: ReminderDigestUser,
  formatCtx: EmailFormatContext,
): Promise<void> {
  const config = requireEmailConfig();
  const lng = formatCtx.locale;
  const bundle = getPreloadedCopy(reminderCopyCache(), lng);
  const copy = buildReminderDigestCopy(bundle);
  const remainingLabel = remainingLabelFormatter(lng);
  const formattedHeadingDate = formatEmailDateFromIso(user.targetDate, formatCtx, "long");
  const subject = readCopyString(bundle, "subject", { targetDate: formattedHeadingDate });

  const { html, text } = await renderEmailParts(
    ReminderDigestEmail({
      ...emailDocumentProps(lng, subject),
      appOrigin: resolveAppOrigin(),
      copy,
      formattedHeadingDate,
      manageNotificationsUrl: appPreferencesUrl(),
      reminders: user.reminders.map((reminder) => ({
        date: reminder.date,
        // The day of this occurrence. `date` keeps the original year, or the year-less marker.
        dateLabel: formatEmailDateFromIso(reminder.occurrenceDate, formatCtx),
        note: reminder.note ?? null,
        notifyDaysBefore: reminder.notifyDaysBefore,
        notifyOn: reminder.notifyOn,
        personAvatar: reminder.personAvatar ?? null,
        personId: reminder.personId,
        personName: reminder.personName,
        remainingLabel: remainingLabel(reminder.daysRemaining),
        type: reminder.type,
        typeLabel: copy.dateTypes[reminder.type],
      })),
      targetDate: user.targetDate,
      userId: user.userId,
    }),
  );

  await sendRenderedEmail({
    from: formatEmailFrom(config.fromAddress),
    html,
    messageId: reminderMessageId(user, config.fromAddress),
    replyTo: config.replyToAddress,
    subject,
    text,
    to: user.email,
  });
}
