import { normalizePhoneParts } from "@bondery/helpers/phone";
import type {
  CardAddressType,
  CardEmailInputType,
  CardPhoneInputType,
} from "#carddav-projection.js";
import { splitUnescaped, unescapeVCardText } from "#carddav-text.js";
import type { VCardProperty } from "#model.js";
import { getParameter } from "#parse/property-parsing.js";

const TEL_SCHEME_RE = /^tel:/iu;
const DATA_URI_RE = /^data:(?<group1>[^;,]+)?(?<group2>;base64)?,(?<group3>.*)$/su;
const WHITESPACE_RE = /\s+/gu;

interface DeviceCardPhoto {
  bytes: Uint8Array;
  mediaType: string;
}

function plainText(value: string): string {
  return unescapeVCardText(value).trim();
}

function isPreferred(entry: VCardProperty, types: string[]): boolean {
  return types.includes("pref") || getParameter(entry, "PREF")?.values[0] === "1";
}

function labelIncludes(label: string | null, word: string): boolean {
  return label?.toLowerCase().includes(word) ?? false;
}

function phoneType(types: string[], label: string | null): CardPhoneInputType {
  if (
    types.some((type) => type === "cell" || type === "iphone" || type === "mobile") ||
    labelIncludes(label, "mobile") ||
    labelIncludes(label, "iphone")
  ) {
    return "mobile";
  }
  return types.includes("work") || labelIncludes(label, "work") ? "work" : "home";
}

function emailType(types: string[], label: string | null): Exclude<CardEmailInputType, "personal"> {
  return types.includes("work") || labelIncludes(label, "work") ? "work" : "home";
}

function addressType(types: string[]): CardAddressType {
  if (types.includes("work")) {
    return "work";
  }
  return types.includes("home") ? "home" : "other";
}

/** Phone number of a device as digits with a leading plus. A national number needs a country. */
function deviceNumber(value: string, defaultCountry: string | null): string {
  const raw = value.replace(TEL_SCHEME_RE, "");
  if (raw.trim().startsWith("+")) {
    return raw;
  }
  const normalized = normalizePhoneParts("", raw, { defaultCountry });
  return "error" in normalized ? raw : `${normalized.prefix}${normalized.value}`;
}

/**
 * True when Bondery can store the number. A number it cannot read stays on the card as an extra,
 * so the device keeps it and no write is refused because of it.
 */
function isReadablePhone(value: string, defaultCountry: string | null): boolean {
  return !(
    "error" in normalizePhoneParts("", value.replace(TEL_SCHEME_RE, ""), { defaultCountry })
  );
}

function decodePhoto(entry: VCardProperty): DeviceCardPhoto | null {
  const encoding = getParameter(entry, "ENCODING")?.values[0]?.toLowerCase();
  const declared =
    getParameter(entry, "MEDIATYPE")?.values[0] ?? getParameter(entry, "TYPE")?.values[0];
  const toMediaType = (value: string | undefined): string => {
    if (!value) {
      return "image/jpeg";
    }
    const lower = value.toLowerCase();
    if (lower.includes("/")) {
      return lower;
    }
    return lower === "jpg" ? "image/jpeg" : `image/${lower}`;
  };

  const dataUri = DATA_URI_RE.exec(entry.value.trim());
  let base64: string | null = null;
  if (dataUri) {
    base64 = dataUri[2] ? (dataUri[3] ?? null) : null;
  } else if (encoding === "b" || encoding === "base64") {
    base64 = entry.value;
  }
  if (!base64) {
    return null;
  }
  const bytes = Buffer.from(base64.replace(WHITESPACE_RE, ""), "base64");
  if (bytes.length === 0) {
    return null;
  }
  return { bytes: new Uint8Array(bytes), mediaType: toMediaType(dataUri?.[1] ?? declared) };
}

function component(value: string): string {
  return splitUnescaped(value, ",").map(plainText).filter(Boolean).join(" ");
}

export type { DeviceCardPhoto };
export {
  addressType,
  component,
  decodePhoto,
  deviceNumber,
  emailType,
  isPreferred,
  isReadablePhone,
  phoneType,
  plainText,
};
