"use client";

import { useHotkeys } from "@mantine/hooks";
import { useEffect } from "react";
import { useRunCommand } from "./CommandRegistryProvider";
import { COMMAND_CATALOG } from "./catalog";
import { isSingleKeyHotkey } from "./hotkey";
import { hasVisibleAriaModal } from "./overlayGuard";
import { matchesProducedCharacter } from "./producedCharacter";

const INPUT_TAGS = ["INPUT", "SELECT", "TEXTAREA"];

function shouldIgnoreTarget(event: KeyboardEvent): boolean {
  const { target } = event;
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.isContentEditable || INPUT_TAGS.includes(target.tagName);
}

export function CommandHotkeys() {
  const run = useRunCommand();
  const letterCommands = COMMAND_CATALOG.filter(
    (command) =>
      command.hotkey &&
      command.hotkeyOwner === "shell" &&
      command.hotkey !== "?" &&
      isSingleKeyHotkey(command.hotkey),
  );

  useHotkeys(
    letterCommands.map((command) => [
      command.hotkey ?? "",
      () => {
        if (command.hotkey && isSingleKeyHotkey(command.hotkey) && hasVisibleAriaModal()) {
          return;
        }
        if (command.showInPalette) {
          run(command.id);
        }
      },
    ]),
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.isComposing) {
        return;
      }
      if (!matchesProducedCharacter("?", event)) {
        return;
      }
      if (shouldIgnoreTarget(event)) {
        return;
      }
      if (hasVisibleAriaModal()) {
        return;
      }
      event.preventDefault();
      run("keyboard-shortcuts");
    }
    document.documentElement.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.removeEventListener("keydown", onKeyDown);
    };
  }, [run]);

  return null;
}
