import "server-only";

import "@/lib/i18n/ensureServerI18next";
import type { SupportedLocale } from "@bondery/schemas/locale";
import type { BranchPrefixFor, NamespaceKey, TranslateFn } from "@bondery/translations";
import { getT } from "next-i18next/server";
import { resolveMarketingLocale } from "@/lib/i18n/resolveMarketingLocale.server";

/**
 * Load a namespace for an explicit locale. Open Graph image routes must use this:
 * they have `params.lng` and no request headers during `next build`.
 */
export async function getServerNamespaceTranslations<
  NS extends NamespaceKey,
  const Prefix extends BranchPrefixFor<NS> | undefined = undefined,
>(namespace: NS, locale: SupportedLocale, keyPrefix?: Prefix): Promise<TranslateFn<NS, Prefix>> {
  const { t } = await getT(namespace as Parameters<typeof getT>[0], {
    lng: locale,
    ...(keyPrefix ? { keyPrefix } : {}),
  });
  return t as TranslateFn<NS, Prefix>;
}

/**
 * Namespace-scoped server translation helper for metadata and RSC.
 */
export async function createServerNamespaceHook<
  NS extends NamespaceKey,
  const Prefix extends BranchPrefixFor<NS> | undefined = undefined,
>(namespace: NS, keyPrefix?: Prefix): Promise<TranslateFn<NS, Prefix>> {
  const locale = await resolveMarketingLocale();
  return getServerNamespaceTranslations(namespace, locale, keyPrefix);
}
