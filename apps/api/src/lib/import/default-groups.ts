import type { InstagramImportSource, VCardSourceId } from "@bondery/schemas";
import type { SyncedWrite } from "../sync/synced-write.js";

type DefaultImportGroupKey =
  | "linkedin_import"
  | "instagram_followers"
  | "instagram_following"
  | "instagram_close_friends"
  | "extension_linkedin"
  | "extension_instagram"
  | "thunderbird_import"
  | "outlook_import"
  | "seznam_import"
  | "vcard_import";

const DEFAULT_IMPORT_GROUPS: Record<
  DefaultImportGroupKey,
  {
    label: string;
    color: string;
    emoji: string;
  }
> = {
  extension_instagram: {
    color: "#E4405F",
    emoji: "📷",
    label: "Instagram: Extension Import",
  },
  extension_linkedin: {
    color: "#0A66C2",
    emoji: "💼",
    label: "LinkedIn: Extension Import",
  },
  instagram_close_friends: {
    color: "#4CAF50",
    emoji: "✨",
    label: "Instagram: Close Friends",
  },
  instagram_followers: {
    color: "#E4405F",
    emoji: "📷",
    label: "Instagram: Followers",
  },
  instagram_following: {
    color: "#C13584",
    emoji: "📷",
    label: "Instagram: Following",
  },
  linkedin_import: {
    color: "#0A66C2",
    emoji: "💼",
    label: "LinkedIn: Connections",
  },
  outlook_import: {
    color: "#0F6CBD",
    emoji: "📨",
    label: "Outlook",
  },
  seznam_import: {
    color: "#CC0000",
    emoji: "📮",
    label: "Seznam",
  },
  thunderbird_import: {
    color: "#1C71D8",
    emoji: "📧",
    label: "Thunderbird",
  },
  vcard_import: {
    color: "#4CAF50",
    emoji: "📱",
    label: "Mobile Contacts",
  },
};

/** Sources that have their own group. A source that is not listed uses `vcard_import`. */
const VCARD_SOURCE_GROUP_KEYS: Partial<Record<VCardSourceId, DefaultImportGroupKey>> = {
  outlook: "outlook_import",
  seznam: "seznam_import",
};

export type { DefaultImportGroupKey };

/**
 * Ensures the given default import group exists for a user and returns its id.
 *
 * The group is identified by its default label. If no such group exists,
 * a new one is created with the default emoji and color and recorded for the sync log.
 */
export async function ensureDefaultImportGroup(
  sw: SyncedWrite,
  key: DefaultImportGroupKey,
): Promise<string> {
  const { db, userId } = sw;
  const defaults = DEFAULT_IMPORT_GROUPS[key];

  const existing = await db.group.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
    where: { label: defaults.label, userId },
  });

  if (existing?.id) {
    return existing.id;
  }

  const createdGroup = await sw.db.group.create({
    data: {
      color: defaults.color,
      emoji: defaults.emoji,
      label: defaults.label,
      userId,
    },
    select: { id: true },
  });
  sw.touch("groups", [createdGroup.id]);

  return createdGroup.id;
}

/**
 * Ensures default import group exists and upserts memberships for provided contacts.
 *
 * Only unique person ids are inserted and duplicate memberships are ignored.
 * Call it inside `withSyncedWrite` so the new rows reach the sync log.
 */
export async function assignContactsToDefaultImportGroup(
  sw: SyncedWrite,
  key: DefaultImportGroupKey,
  personIds: string[],
): Promise<void> {
  const uniquePersonIds = Array.from(new Set(personIds.filter(Boolean)));

  if (uniquePersonIds.length === 0) {
    return;
  }

  const groupId = await ensureDefaultImportGroup(sw, key);

  const memberships = await sw.db.peopleGroup.createManyAndReturn({
    data: uniquePersonIds.map((personId) => ({
      groupId,
      personId,
      userId: sw.userId,
    })),
    select: { id: true },
    skipDuplicates: true,
  });
  sw.touch(
    "people_groups",
    memberships.map((membership) => membership.id),
  );
}

/**
 * Maps Instagram import sources to default auto-group keys.
 *
 * @param sources Sources attached to a parsed Instagram contact.
 * @returns Unique default-group keys that should receive this contact.
 */
export function toInstagramImportGroupKeys(
  sources: InstagramImportSource[],
): DefaultImportGroupKey[] {
  const keys = new Set<DefaultImportGroupKey>();

  for (const source of sources) {
    if (source === "followers") {
      keys.add("instagram_followers");
      continue;
    }

    if (source === "following") {
      keys.add("instagram_following");
      continue;
    }

    if (source === "close_friends") {
      keys.add("instagram_close_friends");
    }
  }

  return Array.from(keys);
}

/**
 * Maps the source of a contacts-file import to its default group key.
 *
 * Outlook and Seznam have their own groups. Every other source, and a missing one, keeps the
 * shared `vcard_import` group.
 *
 * @param source Contact app the user chose or the detector found, when the client sent one.
 */
export function toVCardImportGroupKey(source: VCardSourceId | undefined): DefaultImportGroupKey {
  return (source && VCARD_SOURCE_GROUP_KEYS[source]) ?? "vcard_import";
}
