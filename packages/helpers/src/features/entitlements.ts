/**
 * The paid license seam. See ADR 0038 section 10.
 *
 * A paid license is how a self-hoster buys a feature such as SSO. It is **not built**. This
 * module is the seam phase 5 slots into: a source with one method, and the one implementation
 * that allows everything.
 *
 * There is deliberately no token parsing, no signature check, no key loading and no expiry
 * here. Phase 5 adds a source that verifies an offline Ed25519 token, and it waits on a
 * licensing-model decision that is a legal question before it is an engineering one.
 */

/** Answers whether the deployment's license includes one entitlement key. */
export type FeatureEntitlementSource = {
  has: (key: string) => boolean;
};

/**
 * The only entitlement source today: every key is included.
 *
 * No registered feature declares an `entitlement`, so the `unlicensed` state is unreachable.
 * The state stays in the type, so phase 5 adds a source and a claim rather than a refactor.
 */
export const ALLOW_ALL_ENTITLEMENTS: FeatureEntitlementSource = Object.freeze({
  has: (): boolean => true,
});
