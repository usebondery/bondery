import { findLabel, labelText } from "#date-labels.js";
import type { VCardProperty } from "#model.js";

interface Claims {
  claimed: Set<VCardProperty>;
  properties: VCardProperty[];
}

/** Marks a property as read. Returns the text of its `itemN.X-ABLabel`, which is read with it. */
function claim(claims: Claims, entry: VCardProperty): string | null {
  claims.claimed.add(entry);
  const label = findLabel(claims.properties, entry);
  if (!label) {
    return null;
  }
  claims.claimed.add(label);
  return labelText(label);
}

export type { Claims };
export { claim };
