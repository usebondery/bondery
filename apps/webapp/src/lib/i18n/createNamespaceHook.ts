import type { BranchPrefixFor, NamespaceKey, TranslateFn } from "@bondery/translations";
import { useT } from "next-i18next/client";

type HookArguments = Parameters<typeof useT>;

/**
 * Namespace-scoped client translation hook. Namespace is a literal so TypeScript
 * resolves keys only within that namespace catalog.
 */
export function createNamespaceHook<
  Namespace extends NamespaceKey,
  const Prefix extends BranchPrefixFor<Namespace> | undefined = undefined,
>(namespace: Namespace, keyPrefix?: Prefix): TranslateFn<Namespace, Prefix> {
  // A plain string on purpose: TypeScript takes minutes to check the generic prefix against the
  // keys of every namespace. The signature above already checks the caller's prefix.
  const prefix: string | undefined = keyPrefix;
  // biome-ignore lint/correctness/useHookAtTopLevel: factory returns a custom hook
  const { t } = useT(
    namespace as HookArguments[0],
    (prefix ? { keyPrefix: prefix } : undefined) as HookArguments[1],
  );
  return t as TranslateFn<Namespace, Prefix>;
}
