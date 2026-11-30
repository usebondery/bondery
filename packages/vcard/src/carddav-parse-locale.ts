import { TIMEZONES_DATA } from "@bondery/helpers/locale";
import { type Claims, claim } from "#carddav-parse-claims.js";
import { plainText } from "#carddav-parse-values.js";
import type { VCardProperty } from "#model.js";
import { parsePref, parseTimezone } from "#parse/property-parsing.js";

function canonicalIanaTimezone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const match = TIMEZONES_DATA.find(
    (timezone) => timezone.value === trimmed || timezone.group.includes(trimmed),
  );
  return match?.value ?? null;
}

function readTimezone(claims: Claims): string | null {
  for (const entry of claims.properties) {
    if (entry.name !== "TZ") {
      continue;
    }
    const { value, valueType } = parseTimezone(entry);
    if (valueType !== "text") {
      continue;
    }
    const canonical = canonicalIanaTimezone(value);
    if (canonical) {
      claim(claims, entry);
      return canonical;
    }
  }
  return null;
}

function langPrefRank(entry: VCardProperty): number {
  const pref = parsePref(entry);
  return pref ?? Number.POSITIVE_INFINITY;
}

function readLanguage(claims: Claims): string | null {
  const candidates = claims.properties.filter((entry) => entry.name === "LANG");
  if (candidates.length === 0) {
    return null;
  }
  let chosen = candidates[0] as VCardProperty;
  for (const entry of candidates.slice(1)) {
    const chosenRank = langPrefRank(chosen);
    const entryRank = langPrefRank(entry);
    if (entryRank < chosenRank) {
      chosen = entry;
    }
  }
  claim(claims, chosen);
  const trimmed = plainText(chosen.value).trim();
  return trimmed || null;
}

/** Claims every `CATEGORIES` line. The projection never takes tag labels from a device card. */
function readCategories(claims: Claims): void {
  for (const entry of claims.properties) {
    if (entry.name === "CATEGORIES") {
      claim(claims, entry);
    }
  }
}

export { readCategories, readLanguage, readTimezone };
