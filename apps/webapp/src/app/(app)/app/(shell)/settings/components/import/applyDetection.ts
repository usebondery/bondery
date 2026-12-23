import type { VCardSourceId } from "@bondery/schemas";

interface DetectionSwitch {
  activeSource: VCardSourceId;
  didSwitch: boolean;
}

/**
 * Switches the importer presentation when the parsed file is a different known app.
 * Does not switch for `null`, `"other"`, or a match with the current source.
 */
function applyDetection(
  activeSource: VCardSourceId,
  detectedSource: VCardSourceId | null,
): DetectionSwitch {
  if (detectedSource === null || detectedSource === "other" || detectedSource === activeSource) {
    return { activeSource, didSwitch: false };
  }

  return { activeSource: detectedSource, didSwitch: true };
}

export type { DetectionSwitch };
export { applyDetection };
