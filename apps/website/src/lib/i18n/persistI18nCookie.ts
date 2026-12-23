"use client";

import {
  type I18nLanguageCookieOptions,
  serializeI18nLanguageCookie,
} from "@bondery/helpers/locale";
import type { SupportedLocale } from "@bondery/schemas/locale";

/** Persist UI language in `i18next` without `router.refresh()`. */
export function persistI18nCookie(lng: SupportedLocale, options: I18nLanguageCookieOptions): void {
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API cannot set Domain
  document.cookie = serializeI18nLanguageCookie(lng, options);
}
