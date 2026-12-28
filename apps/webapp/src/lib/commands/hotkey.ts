/** A shortcut with no modifier, for example `c` or `?`. */
export function isSingleKeyHotkey(hotkey: string): boolean {
  return !hotkey.includes("+");
}
