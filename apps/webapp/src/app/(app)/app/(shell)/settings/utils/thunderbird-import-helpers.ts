import type { VCardPreparedContact } from "@bondery/schemas";

export type ThunderbirdImportStep =
  | "intro"
  | "instructions"
  | "upload"
  | "processing"
  | "preview"
  | "finished";

export const THUNDERBIRD_STEP_PROGRESS: Record<ThunderbirdImportStep, number> = {
  finished: 100,
  instructions: 30,
  intro: 12,
  preview: 84,
  processing: 68,
  upload: 50,
};

export function sortThunderbirdContactsForPreview(
  contacts: VCardPreparedContact[],
): VCardPreparedContact[] {
  return contacts
    .map((contact, index) => ({ contact, index }))
    .sort((left, right) => {
      const leftRank = left.contact.isValid ? 0 : 1;
      const rightRank = right.contact.isValid ? 0 : 1;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return left.index - right.index;
    })
    .map((entry) => entry.contact);
}
