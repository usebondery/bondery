import "server-only";

import {
  coerceSupportedLocale,
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "@bondery/schemas/locale";
import { headers } from "next/headers";

/** Active locale for marketing chrome (header, footer, metadata). */
export async function resolveMarketingLocale(): Promise<SupportedLocale> {
  try {
    const { lng } = await import("next/root-params");
    const value = await lng?.();
    const fromParams = value ? coerceSupportedLocale(String(value)) : undefined;
    if (fromParams) {
      return fromParams;
    }
  } catch {
    // Fall through to the proxy header.
  }
  try {
    const headerList = await headers();
    const headerLocale = headerList.get("x-i18next-current-language");
    return coerceSupportedLocale(headerLocale ?? DEFAULT_LOCALE) ?? DEFAULT_LOCALE;
  } catch {
    // Open Graph image collection and other build-time loads have no request.
    return DEFAULT_LOCALE;
  }
}
