import type { PostMeta } from "../../../src/app/blog/_lib/types";
import { sveetya } from "../../../src/data/team";
import { updatesCategoryConfig } from "../../../src/lib/blog/categories";

/**
 * Metadata for the December 2026 (v1.12.0) release blog post.
 * Imported by both the MDX file (for Next.js) and metadata.ts (for the announce script).
 */
export const postMeta: PostMeta = {
  announce: {
    enabled: false,
  },
  author: sveetya.name,
  category: updatesCategoryConfig.slug,
  date: "2026-12-22",
  description:
    "Bondery v1.12 syncs your contacts with your phone and computer over CardDAV, imports from Outlook, Seznam and Thunderbird, and fixes the people map.",
  slug: "december-2026-release",
  tags: ["release", "CardDAV", "contact sync", "Outlook import", "self-hosting", "PRM"],
  title: "December 2026 Release: Your Contacts, on Every Device",
};
