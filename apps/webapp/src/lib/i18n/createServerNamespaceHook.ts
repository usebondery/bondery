import "server-only";

import type { BranchPrefixFor, NamespaceKey, TranslateFn } from "@bondery/translations";
import { getT } from "next-i18next/server";
import { resolveLocaleSettings } from "@/lib/i18n/resolveLocaleSettings";

type GetTArguments = Parameters<typeof getT>;

/**
 * Namespace-scoped server translation helper for metadata and RSC.
 */
export async function createServerNamespaceHook<
  Namespace extends NamespaceKey,
  const Prefix extends BranchPrefixFor<Namespace> | undefined = undefined,
>(namespace: Namespace, keyPrefix?: Prefix): Promise<TranslateFn<Namespace, Prefix>> {
  const { locale } = await resolveLocaleSettings();
  // A plain string on purpose: see `createNamespaceHook`.
  const prefix: string | undefined = keyPrefix;
  const { t } = await getT(
    namespace as GetTArguments[0],
    { lng: locale, ...(prefix ? { keyPrefix: prefix } : {}) } as GetTArguments[1],
  );
  return t as TranslateFn<Namespace, Prefix>;
}
