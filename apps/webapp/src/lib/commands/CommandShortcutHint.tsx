"use client";

import { Kbd, parseShortcutKeys } from "@bondery/mantine-next";
import { commandHotkey } from "./catalog";
import type { CommandId } from "./types";

export function CommandShortcutHint({ commandId }: { commandId: CommandId }) {
  const hotkey = commandHotkey(commandId);
  if (!hotkey) {
    return null;
  }
  return <Kbd keys={parseShortcutKeys(hotkey)} size="xs" />;
}
