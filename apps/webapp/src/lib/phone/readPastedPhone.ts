import { extractUsername, formatWhatsAppNumber } from "@bondery/helpers";
import { normalizePhoneParts, resolveTelephonePaste } from "@bondery/helpers/phone";

/**
 * Reads a pasted number or WhatsApp link. A number with its own country code replaces the one in the
 * field. A national number keeps it. Returns `null` when the text is not a phone number.
 */
export function readPastedPhone(
  raw: string,
  currentPrefix: string,
): { prefix: string; value: string } | null {
  const text = raw.trim();
  if (!text) {
    return null;
  }

  const whatsappUser = extractUsername("whatsapp", text);
  if (whatsappUser !== text) {
    const digits = formatWhatsAppNumber(whatsappUser);
    const linked = digits ? resolveTelephonePaste(`+${digits}`) : null;
    return linked && { prefix: linked.prefix, value: linked.value };
  }

  const parsed = normalizePhoneParts(currentPrefix, text, { allowBareInternational: false });
  return "error" in parsed ? null : { prefix: parsed.prefix, value: parsed.value };
}
