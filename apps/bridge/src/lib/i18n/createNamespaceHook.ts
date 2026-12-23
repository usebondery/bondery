import type { BranchPrefixFor, NamespaceKey, TranslateFn } from "@bondery/translations";
import { useTranslation } from "react-i18next";

/**
 * Namespace-scoped translation hook for Bondery Bridge windows.
 */
export function createNamespaceHook<
  TNamespace extends NamespaceKey,
  const TPrefix extends BranchPrefixFor<TNamespace> | undefined = undefined,
>(namespace: TNamespace, keyPrefix?: TPrefix): TranslateFn<TNamespace, TPrefix> {
  // biome-ignore lint/correctness/useHookAtTopLevel: factory returns a custom hook
  const { t } = useTranslation(
    namespace as Parameters<typeof useTranslation>[0],
    keyPrefix ? { keyPrefix } : undefined,
  );
  return t as TranslateFn<TNamespace, TPrefix>;
}
