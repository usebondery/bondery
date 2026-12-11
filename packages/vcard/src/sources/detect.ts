import type { ParsedVCard } from "#model.js";
import type { DetectableVCardSourceId } from "#sources/profiles.js";
import { VCARD_SOURCE_PROFILES } from "#sources/profiles.js";
import type { VCardQuirk, VCardSourceProfile, VCardVersion } from "#sources/types.js";

const SOURCE_PROFILES = Object.values(VCARD_SOURCE_PROFILES);

/**
 * Minimum winning-entry score that counts as a detection.
 *
 * 2 is a Google Contacts 2.1 export: VERSION match only, no PRODID, no quirks.
 * A card below that matches no profile. Proton and Apple score higher because they carry a PRODID.
 * Samsung and Outlook have no PRODID: they score from their listed quirks (quoted-printable and
 * `X-SAMSUNGADR`, or `X-MS-*` properties and a charset parameter). A bare 4.0 card (Seznam,
 * Nextcloud) has neither, so no profile claims it.
 *
 * Known edge: a Google 2.1 card that carries only `CHARSET=UTF-8` is not detected. The Google
 * profile lists no quirks, so the extra `charset-parameter` quirk costs it 2 points and it scores
 * 0. Samsung and Outlook then tie at 2, and a tie gives `null`. Counting `charset-parameter` only
 * for a charset other than UTF-8 would fix it, but then any 2.1 card with a windows-125x charset
 * and no `X-MS-*` property would score as Outlook alone. A test pins the current result.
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

/** Microsoft-only property names, such as `X-MS-OL-DESIGN` and `X-MS-CARDPICTURE`. */
const MS_PROPERTY_PREFIX = "X-MS-";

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
    if (property.parameters.some((parameter) => parameter.name === "CHARSET")) {
      found.add("charset-parameter");
    }
    if (property.name.startsWith(MS_PROPERTY_PREFIX)) {
      found.add("ms-outlook-properties");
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

function winnerOf(entry: ParsedVCard): DetectableVCardSourceId | null {
  let bestId: DetectableVCardSourceId | null = null;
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
  source: DetectableVCardSourceId | null;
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

  const wins = new Map<DetectableVCardSourceId, number>();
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
