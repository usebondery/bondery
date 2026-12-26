/** The picture of a Voyager profile or mini profile, as a URL of one artifact. */

import { LINKEDIN_PHOTO_URL_MAX_LENGTH } from "@bondery/schemas/bridge/limits";

const PHOTO_NEST_KEYS = [
  "com.linkedin.common.VectorImage",
  "vectorImage",
  "displayImageReference",
  "displayImageReferenceResolutionResult",
  "image",
] as const;
const MAX_PHOTO_DEPTH = 4;

interface Artifact {
  url: string;
  width: number;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function httpUrl(value: string): string | null {
  if (value.length === 0 || value.length > LINKEDIN_PHOTO_URL_MAX_LENGTH) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

function artifactsOf(value: unknown, depth: number): Artifact[] {
  const record = depth > MAX_PHOTO_DEPTH ? null : recordOf(value);
  if (!record) {
    return [];
  }
  for (const key of PHOTO_NEST_KEYS) {
    const nested = record[key];
    if (nested && nested !== value) {
      const found = artifactsOf(nested, depth + 1);
      if (found.length > 0) {
        return found;
      }
    }
  }
  const rootUrl = record["rootUrl"];
  const artifacts = record["artifacts"];
  if (typeof rootUrl !== "string" || !Array.isArray(artifacts)) {
    return [];
  }
  const found: Artifact[] = [];
  for (const artifact of artifacts) {
    const row = recordOf(artifact);
    const segment = row?.["fileIdentifyingUrlPathSegment"];
    if (!row || typeof segment !== "string") {
      continue;
    }
    const url = httpUrl(`${rootUrl}${segment}`);
    if (url) {
      found.push({ url, width: typeof row["width"] === "number" ? row["width"] : 0 });
    }
  }
  return found;
}

/**
 * The largest artifact. With `minWidth`, the smallest artifact at least that wide,
 * or the largest one when all are narrower.
 */
function photoUrlOf(profile: Record<string, unknown>, minWidth?: number): string | null {
  let artifacts = artifactsOf(profile["profilePicture"], 0);
  if (artifacts.length === 0) {
    artifacts = artifactsOf(profile["picture"], 0);
  }
  const ascending = artifacts.sort((left, right) => left.width - right.width);
  const wideEnough =
    minWidth === undefined ? undefined : ascending.find((item) => item.width >= minWidth);
  return (wideEnough ?? ascending.at(-1))?.url ?? null;
}

export { photoUrlOf };
