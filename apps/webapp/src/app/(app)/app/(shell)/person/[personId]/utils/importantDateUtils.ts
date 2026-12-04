import type { ImportantDate, ImportantDateType } from "@bondery/schemas";

export interface ImportantDateDraft {
  date: Date | null;
  note: string;
  notifyDaysBefore: number | null;
  type: ImportantDateType | null;
}

export function createDraftDate(): ImportantDateDraft {
  return {
    date: null,
    note: "",
    notifyDaysBefore: null,
    type: null,
  };
}

export function parseNotifyValue(value: string | null): 1 | 3 | 7 | null {
  if (value === "1" || value === "3" || value === "7") {
    return Number(value) as 1 | 3 | 7;
  }

  return null;
}

export function areDatesEqual(first: ImportantDate[], second: ImportantDate[]): boolean {
  if (first.length !== second.length) {
    return false;
  }

  return first.every((firstEvent, index) => {
    const secondEvent = second[index];
    if (!secondEvent) {
      return false;
    }

    return (
      firstEvent.id === secondEvent.id &&
      firstEvent.type === secondEvent.type &&
      firstEvent.date === secondEvent.date &&
      (firstEvent.note ?? "") === (secondEvent.note ?? "") &&
      (firstEvent.notifyDaysBefore ?? null) === (secondEvent.notifyDaysBefore ?? null)
    );
  });
}
