import type { BridgeProtocolErrorCode } from "@bondery/schemas/bridge";
import type { SectionErrorCode } from "#linkedin/scrape/contract.js";

type Assert<T extends true> = T;

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/**
 * Bridge reply errors are every `SectionErrorCode`, plus `auth_required` and `throttled`.
 * `throttled` is already a section code, so the extra member is `auth_required`.
 */
export type SectionErrorCodesMatchBridgeProtocol = Assert<
  Equal<BridgeProtocolErrorCode, SectionErrorCode | "auth_required" | "throttled">
>;
