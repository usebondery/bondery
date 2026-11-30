import "server-only";

import {
  type BranchPrefixFor,
  coerceSupportedLocale,
  DEFAULT_LOCALE,
  type NamespaceKey,
  type TranslateFn,
} from "@bondery/translations";
import { headers } from "next/headers";
import { getT } from "next-i18next/server";

/**
 * Namespace-scoped server translation helper for metadata and RSC.
 */
export async function createServerNamespaceHook<
  NS extends NamespaceKey,
  const Prefix extends BranchPrefixFor<NS> | undefined = undefined,
>(namespace: NS, keyPrefix?: Prefix): Promise<TranslateFn<NS, Prefix>> {
  const headerList = await headers();
  const headerLocale = headerList.get("x-i18next-current-language");
  const locale = headerLocale
    ? (coerceSupportedLocale(headerLocale) ?? DEFAULT_LOCALE)
    : DEFAULT_LOCALE;
  const { t } = await getT(namespace as Parameters<typeof getT>[0], {
    lng: locale,
    ...(keyPrefix ? { keyPrefix } : {}),
  });
  return t as TranslateFn<NS, Prefix>;
}
