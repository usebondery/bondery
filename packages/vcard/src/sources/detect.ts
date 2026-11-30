import type { VCardSourceId } from "@bondery/schemas";
import type { ParsedVCard } from "#model.js";
import { VCARD_SOURCE_PROFILES } from "#sources/profiles.js";
import type { VCardQuirk, VCardSourceProfile, VCardVersion } from "#sources/types.js";

const SOURCE_PROFILES = Object.values(VCARD_SOURCE_PROFILES);

/**
 * Minimum winning-entry score that counts as a detection.
 *
 * 2 is a Google Contacts 2.1 export: VERSION match only, no PRODID, no quirks.
 * A card below that matches no profile. Apple, Proton, and Samsung score higher
 * because they carry a PRODID or listed quirks.
 */
const DETECTION_THRESHOLD = 2;

const PRODID_MATCH = 8;
const PRODID_MISS = 4;
const VERSION_MATCH = 2;
const QUIRK_MATCH = 1;
/** Applied once per card. Further misses would drop a QP-only Samsung card below the threshold. */
const QUIRK_MISS = 1;
/** Extra quirks (in the card, not in the profile) so Google 2.1 loses to a QP Samsung card. */
const EXTRA_QUIRK_MISS = 2;

const VCARD_VERSIONS = new Set<VCardVersion>(["2.1", "3.0", "4.0"]);

function isVCardVersion(value: string | null): value is VCardVersion {
  return value !== null && VCARD_VERSIONS.has(value as VCardVersion);
}

function encodingOf(property: ParsedVCard["raw"]["properties"][number]): string | undefined {
  return property.parameters.find((parameter) => parameter.name === "ENCODING")?.values[0];
}

function quirksOf(entry: ParsedVCard): Set<VCardQuirk> {
  const found = new Set<VCardQuirk>();

  for (const property of entry.raw.properties) {
    if (property.group !== undefined) {
      found.add("item-group-prefix");
    }

    const encoding = encodingOf(property)?.toLowerCase();
    if (encoding === "quoted-printable") {
      found.add("quoted-printable");
    }
    if (property.name === "PHOTO" && (encoding === "b" || encoding === "base64")) {
      found.add("inline-base64-photo");
    }
    if (property.name === "X-SAMSUNGADR") {
      found.add("samsung-adr");
    }
  }

  for (const photo of entry.card.photos) {
    if (photo.source === "legacy-inline") {
      found.add("inline-base64-photo");
    }
  }

  return found;
}

function scoreEntry(entry: ParsedVCard, profile: VCardSourceProfile) {
  let score = 0;
  const productId = entry.card.productId ?? "";
  const prodIdMatched = profile.prodIdPatterns.some((pattern) => pattern.test(productId));

  if (prodIdMatched) {
    score += PRODID_MATCH;
  } else if (profile.prodIdPatterns.length > 0) {
    score -= PRODID_MISS;
  }

  if (isVCardVersion(entry.raw.version) && profile.versions.includes(entry.raw.version)) {
    score += VERSION_MATCH;
  }

  const present = quirksOf(entry);
  let missingQuirk = false;
  for (const quirk of profile.quirks) {
    if (present.has(quirk)) {
      score += QUIRK_MATCH;
    } else {
      missingQuirk = true;
    }
  }
  if (missingQuirk) {
    score -= QUIRK_MISS;
  }

  const listed = new Set(profile.quirks);
  for (const quirk of present) {
    if (!listed.has(quirk)) {
      score -= EXTRA_QUIRK_MISS;
    }
  }

  return score;
}

function winnerOf(entry: ParsedVCard): Exclude<VCardSourceId, "other"> | null {
  let bestId: Exclude<VCardSourceId, "other"> | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  let tied = false;

  for (const profile of SOURCE_PROFILES) {
    const score = scoreEntry(entry, profile);
    if (score > bestScore) {
      bestId = profile.id;
      bestScore = score;
      tied = false;
      continue;
    }
    if (score === bestScore) {
      tied = true;
    }
  }

  if (tied || bestId === null || bestScore < DETECTION_THRESHOLD) {
    return null;
  }

  return bestId;
}

interface DetectVCardSourceResult {
  confidence: number;
  source: VCardSourceId | null;
}

/**
 * Picks the contact app that produced a parsed vCard upload.
 *
 * Scores each card against each profile: PRODID (strong), VERSION, then quirks.
 * Returns the source that won the most cards. Returns `source: null` when cards
 * are mixed, unknown, or below {@link DETECTION_THRESHOLD}.
 */
function detectVCardSource(parsed: ParsedVCard[]): DetectVCardSourceResult {
  if (parsed.length === 0) {
    return { confidence: 0, source: null };
  }

  const wins = new Map<Exclude<VCardSourceId, "other">, number>();
  for (const entry of parsed) {
    const winner = winnerOf(entry);
    if (winner === null) {
      continue;
    }
    wins.set(winner, (wins.get(winner) ?? 0) + 1);
  }

  if (wins.size === 0) {
    return { confidence: 0, source: null };
  }

  const ranked = [...wins.entries()].sort((left, right) => right[1] - left[1]);
  const [leader, runnerUp] = ranked;
  if (leader === undefined || leader[1] === 0) {
    return { confidence: 0, source: null };
  }
  if (runnerUp !== undefined && runnerUp[1] === leader[1]) {
    return { confidence: 0, source: null };
  }

  return { confidence: leader[1] / parsed.length, source: leader[0] };
}

export type { DetectVCardSourceResult };
export { DETECTION_THRESHOLD, detectVCardSource };
