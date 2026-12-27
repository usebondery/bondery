import { canonicalHandleForPlatform } from "../contacts/canonical-handle.js";
import type { SocialPlatform } from "../contacts/socials.js";

export function resolvePrimarySocial(payload: {
  instagram?: string;
  linkedin?: string;
  facebook?: string;
}): { platform: SocialPlatform; handle: string } | null {
  const instagram = canonicalHandleForPlatform("instagram", payload.instagram);
  if (instagram) {
    return { handle: instagram, platform: "instagram" };
  }

  const linkedin = canonicalHandleForPlatform("linkedin", payload.linkedin);
  if (linkedin) {
    return { handle: linkedin, platform: "linkedin" };
  }

  const facebook = canonicalHandleForPlatform("facebook", payload.facebook);
  if (facebook) {
    return { handle: facebook, platform: "facebook" };
  }

  return null;
}

export function resolveExtensionDefaultGroup(platform: SocialPlatform) {
  if (platform === "linkedin") {
    return "extension_linkedin" as const;
  }

  if (platform === "instagram") {
    return "extension_instagram" as const;
  }

  return null;
}
