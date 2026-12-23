import { isDeepStrictEqual } from "node:util";
import {
  CARD_FIELD_GROUPS,
  type CardExtras,
  type CardFieldGroup,
  type CardProjection,
  readFieldGroup,
} from "@bondery/vcard";

/** Field groups the merge compares as projection values. The photo group needs the image bytes. */
type MergedFieldGroup = Exclude<CardFieldGroup, "photo">;

const MERGED_FIELD_GROUPS = CARD_FIELD_GROUPS.filter(
  (group): group is MergedFieldGroup => group !== "photo",
);

interface FieldGroupMerge {
  /** Groups where both Bondery and the device changed the value. The device wins. */
  conflicts: MergedFieldGroup[];
  /** Groups to write to Bondery: the device changed them and the value differs from Bondery. */
  take: MergedFieldGroup[];
}

/**
 * Normalizes a group value for comparison. The stored base comes back from `jsonb`, which drops
 * `undefined` fields and reorders keys, so both sides go through one JSON round trip.
 */
function comparable(projection: CardProjection, group: MergedFieldGroup): unknown {
  return JSON.parse(JSON.stringify(readFieldGroup(projection, group) ?? null));
}

/**
 * Three-way merge per field group (ADR 0036). The base is the card version the device last saw.
 *
 * - The device value equals the base: the device did not touch the group. Keep Bondery.
 * - The device value equals Bondery: nothing to write.
 * - Otherwise the device changed it. When Bondery also moved away from the base, both sides
 *   changed the group and the device wins, because its edit is the later one.
 *
 * With `base` equal to `current`, every group the device changed is taken and none conflicts.
 *
 * @param base Projection of the card the device last saw.
 * @param current Projection of the card in Bondery now.
 * @param device Projection of the card the device sent.
 */
function mergeFieldGroups(
  base: CardProjection,
  current: CardProjection,
  device: CardProjection,
): FieldGroupMerge {
  const take: MergedFieldGroup[] = [];
  const conflicts: MergedFieldGroup[] = [];

  for (const group of MERGED_FIELD_GROUPS) {
    const fromDevice = comparable(device, group);
    if (isDeepStrictEqual(fromDevice, comparable(base, group))) {
      continue;
    }
    if (isDeepStrictEqual(fromDevice, comparable(current, group))) {
      continue;
    }
    take.push(group);
    if (!isDeepStrictEqual(comparable(current, group), comparable(base, group))) {
      conflicts.push(group);
    }
  }
  return { conflicts, take };
}

interface ExtrasMerge {
  /** True when both Bondery and the device moved the extras away from the base. */
  conflict: boolean;
  /** True when the extras the device sent replace the stored ones. */
  take: boolean;
}

function sameValue(left: unknown, right: unknown): boolean {
  return isDeepStrictEqual(
    JSON.parse(JSON.stringify(left ?? null)),
    JSON.parse(JSON.stringify(right ?? null)),
  );
}

/**
 * Merges the extras as one field group. Without a base the extras of that version are unknown
 * (a version row from before extras were kept), and the device wins.
 *
 * @param base Extras of the card the device last saw. Null when unknown.
 * @param current Extras stored now.
 * @param device Extras the device sent.
 */
function mergeExtras(
  base: CardExtras | null,
  current: CardExtras,
  device: CardExtras,
): ExtrasMerge {
  if (sameValue(device, current)) {
    return { conflict: false, take: false };
  }
  if (base === null) {
    return { conflict: false, take: true };
  }
  if (sameValue(device, base)) {
    return { conflict: false, take: false };
  }
  return { conflict: !sameValue(current, base), take: true };
}

type PhotoAction = "keep" | "remove" | "store";

interface PhotoDecisionInput {
  /** Avatar version of the card the device last saw. Null when it had no photo. */
  baseVersion: string | null;
  /** Avatar version in Bondery now. Null when the person has no avatar. */
  currentVersion: string | null;
  /** True when the device card carries a photo. */
  deviceHasPhoto: boolean;
  /** True when the stored avatar has the same bytes as the photo the device sent. */
  deviceMatchesStored: boolean;
}

/**
 * What a device PUT does to the avatar.
 *
 * A device often sends back the photo it received, so equal bytes mean no change. When Bondery
 * replaced the avatar after the device last saw the card, the photo in the PUT is most likely
 * the old one. The server keeps no copy of old photos and cannot tell an echo from an edit, so
 * Bondery keeps its avatar. A card that had a photo and now has none removes the avatar.
 */
function decidePhoto(input: PhotoDecisionInput): PhotoAction {
  const { baseVersion, currentVersion, deviceHasPhoto, deviceMatchesStored } = input;
  if (!deviceHasPhoto) {
    return baseVersion !== null && currentVersion !== null ? "remove" : "keep";
  }
  if (baseVersion === null) {
    return currentVersion !== null && deviceMatchesStored ? "keep" : "store";
  }
  if (currentVersion !== baseVersion) {
    return "keep";
  }
  return deviceMatchesStored ? "keep" : "store";
}

export type { ExtrasMerge, FieldGroupMerge, MergedFieldGroup, PhotoAction, PhotoDecisionInput };
export { decidePhoto, MERGED_FIELD_GROUPS, mergeExtras, mergeFieldGroups };
