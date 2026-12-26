import type { BranchPrefixFor, NamespaceKey, TranslateFn } from "@bondery/translations";
import { useTranslation } from "react-i18next";

type HookArguments = Parameters<typeof useTranslation>;

/**
 * Namespace-scoped client translation hook for the chrome extension popup.
 */
export function createNamespaceHook<
  Namespace extends NamespaceKey,
  const Prefix extends BranchPrefixFor<Namespace> | undefined = undefined,
>(namespace: Namespace, keyPrefix?: Prefix): TranslateFn<Namespace, Prefix> {
  // A plain string on purpose: TypeScript takes minutes to check the generic prefix against the
  // keys of every namespace. The signature above already checks the caller's prefix.
  const prefix: string | undefined = keyPrefix;
  // biome-ignore lint/correctness/useHookAtTopLevel: factory returns a custom hook
  const { t } = useTranslation(
    namespace as HookArguments[0],
    (prefix ? { keyPrefix: prefix } : undefined) as HookArguments[1],
  );
  return t as TranslateFn<Namespace, Prefix>;
}
