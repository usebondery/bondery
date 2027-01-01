/**
 * Finds the stored row that each incoming entry stands for, when the sender does not know our ids.
 * A device card and an assistant tool call are such senders. `keyOf` returns the text that makes
 * two entries the same. Each stored row is used once, so two equal entries get two rows.
 */
export function matchStoredEntries<Entry, Stored>(
  entries: readonly Entry[],
  stored: readonly Stored[],
  keyOf: { entry: (entry: Entry) => string; stored: (row: Stored) => string },
): { entry: Entry; stored: Stored | undefined }[] {
  const unmatched = [...stored];
  return entries.map((entry) => {
    const key = keyOf.entry(entry);
    const index = unmatched.findIndex((row) => keyOf.stored(row) === key);
    return { entry, stored: index === -1 ? undefined : unmatched.splice(index, 1)[0] };
  });
}

/** The same phone number has the same key. */
export function phoneEntryKey(phone: { prefix: string; value: string }): string {
  return `${phone.prefix}|${phone.value}`;
}

/** The same email address in other letter case has the same key. */
export function emailEntryKey(email: { value: string }): string {
  return email.value.trim().toLowerCase();
}

/** The same address text in other letter case has the same key. */
export function addressEntryKey(address: { value: string }): string {
  return address.value.trim().toLowerCase();
}

/** The same important date has the same key. `date` is `YYYY-MM-DD`. */
export function importantDateEntryKey(entry: {
  date: string;
  note?: string | null;
  type: string;
}): string {
  return `${entry.type}|${entry.date}|${entry.note ?? ""}`;
}
