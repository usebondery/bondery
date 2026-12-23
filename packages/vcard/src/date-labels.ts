import type { ImportantDateType } from "@bondery/schemas";
import { unescapeVCardText } from "#carddav-text.js";
import type { VCardProperty } from "#model.js";

const LABEL_NAME = "X-ABLABEL";

/** Standard Apple labels are written as `_$!<Name>!$_`. */
const APPLE_STANDARD_LABEL_RE: RegExp = /^_\$!<(?<group1>.*)>!\$_$/su;

/** Labels the writer gives to important dates, and the reader maps back. */
const DATE_TYPE_LABELS: Record<ImportantDateType, string> = {
  anniversary: "Anniversary",
  birthday: "Birthday",
  graduation: "Graduation",
  nameday: "Name day",
  other: "Other",
};

/** A label the writer gives: the type, and the note after a colon. */
const PLAIN_DATE_LABEL_RE =
  /^(?<group1>Birthday|Anniversary|Name day|Graduation|Other)(?:: (?<group2>[\s\S]*))?$/u;

/** The `itemN.X-ABLabel` that belongs to `itemN.<entry>`. */
function findLabel(properties: VCardProperty[], entry: VCardProperty): VCardProperty | undefined {
  return entry.group
    ? properties.find(
        (candidate) => candidate.group === entry.group && candidate.name === LABEL_NAME,
      )
    : undefined;
}

function labelText(label: VCardProperty): string {
  return unescapeVCardText(label.value).trim();
}

/** Type and note of an `X-ABDATE`, for the CardDAV reader and the file reader. */
function dateTypeFromLabel(label: string | null): {
  note: string;
  type: ImportantDateType;
} {
  const typeByLabel = Object.entries(DATE_TYPE_LABELS) as [ImportantDateType, string][];
  const typeOf = (name: string) =>
    typeByLabel.find(([, known]) => known.toLowerCase() === name.toLowerCase())?.[0] ?? "other";

  if (!label) {
    return { note: "", type: "other" };
  }
  const standard = APPLE_STANDARD_LABEL_RE.exec(label);
  if (standard) {
    return { note: "", type: typeOf(standard[1] ?? "") };
  }
  const plain = PLAIN_DATE_LABEL_RE.exec(label);
  if (plain) {
    return { note: plain[2] ?? "", type: typeOf(plain[1] ?? "") };
  }
  return { note: label, type: "other" };
}

export { APPLE_STANDARD_LABEL_RE, DATE_TYPE_LABELS, dateTypeFromLabel, findLabel, labelText };
