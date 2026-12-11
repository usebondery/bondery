import { unescapeVCardText } from "#carddav-text.js";
import type { VCardProperty } from "#model.js";

const LABEL_NAME = "X-ABLABEL";

interface Claims {
  claimed: Set<VCardProperty>;
  properties: VCardProperty[];
}

/** Marks a property as read. Returns the text of its `itemN.X-ABLabel`, which is read with it. */
function claim(claims: Claims, entry: VCardProperty): string | null {
  claims.claimed.add(entry);
  if (!entry.group) {
    return null;
  }
  const label = claims.properties.find(
    (candidate) => candidate.group === entry.group && candidate.name === LABEL_NAME,
  );
  if (!label) {
    return null;
  }
  claims.claimed.add(label);
  return unescapeVCardText(label.value).trim();
}

export type { Claims };
export { claim };
