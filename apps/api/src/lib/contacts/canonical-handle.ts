import { canonicalSocialHandle } from "@bondery/helpers/socials";

/** Canonical handle for storage or lookup. Null when the value is not valid for the platform. */
export function canonicalHandleForPlatform(
  platform: string,
  input: string | null | undefined,
  options?: { defaultCountry?: string | null; dialCode?: string },
): string | null {
  if (typeof input !== "string") {
    return null;
  }
  return canonicalSocialHandle(platform, input, options);
}
