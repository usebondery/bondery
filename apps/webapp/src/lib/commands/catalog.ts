import {
  IconBook2,
  IconCalendarPlus,
  IconDatabaseImport,
  IconFileZip,
  IconKeyboard,
  IconMail,
  IconMicrophone,
  IconSearch,
  IconUserPlus,
  IconUserSearch,
} from "@tabler/icons-react";
import type { CommandCatalogEntry, CommandId } from "./types";

const COMMAND_CATALOG: readonly CommandCatalogEntry[] = [
  {
    descriptionKey: "LogInteractionDescription",
    hotkey: "n",
    hotkeyOwner: "shell",
    icon: IconCalendarPlus,
    id: "log-interaction",
    keywords: ["interaction", "log", "meeting", "call", "activity", "new"],
    labelKey: "LogInteraction",
    paletteGroup: "actions",
    showInPalette: true,
  },
  {
    descriptionKey: "AddPersonDescription",
    hotkey: "c",
    hotkeyOwner: "shell",
    icon: IconUserPlus,
    id: "add-person",
    keywords: ["person", "contact", "add", "create", "new"],
    labelKey: "AddPerson",
    paletteGroup: "actions",
    showInPalette: true,
  },
  {
    descriptionKey: "FindPersonDescription",
    hotkey: "f",
    hotkeyOwner: "shell",
    icon: IconUserSearch,
    id: "find-person",
    keywords: ["find", "search", "person", "contact", "lookup"],
    labelKey: "FindPerson",
    paletteGroup: "actions",
    showInPalette: true,
  },
  {
    descriptionKey: "CommandPaletteDescription",
    hotkey: "mod+k",
    hotkeyOwner: "spotlight",
    icon: IconSearch,
    id: "command-palette",
    keywords: ["command", "palette", "search", "actions"],
    labelKey: "CommandPalette",
    paletteGroup: "actions",
    showInPalette: false,
  },
  {
    descriptionKey: "DictateDescription",
    hotkey: "mod+shift+m",
    hotkeyOwner: "composer",
    icon: IconMicrophone,
    id: "dictate",
    keywords: ["dictate", "speech", "microphone", "voice", "chat"],
    labelKey: "Dictate",
    paletteGroup: "actions",
    showInPalette: false,
  },
  {
    descriptionKey: "ExportDataDescription",
    icon: IconFileZip,
    id: "export-data",
    keywords: ["export", "download", "zip", "data"],
    labelKey: "ExportData",
    paletteGroup: "actions",
    showInPalette: true,
  },
  {
    descriptionKey: "ImportDataDescription",
    icon: IconDatabaseImport,
    id: "import-data",
    keywords: ["import", "zip", "data"],
    labelKey: "ImportData",
    paletteGroup: "actions",
    showInPalette: true,
  },
  {
    descriptionKey: "KeyboardShortcutsDescription",
    hotkey: "?",
    hotkeyOwner: "shell",
    icon: IconKeyboard,
    id: "keyboard-shortcuts",
    keywords: ["keyboard", "shortcuts", "hotkeys", "keys", "help"],
    labelKey: "KeyboardShortcuts",
    paletteGroup: "help",
    showInPalette: true,
  },
  {
    descriptionKey: "DocumentationDescription",
    icon: IconBook2,
    id: "docs",
    keywords: ["docs", "help", "documentation", "guide", "learn"],
    labelKey: "Documentation",
    paletteGroup: "help",
    showInPalette: true,
  },
  {
    descriptionKey: "ContactUsDescription",
    icon: IconMail,
    id: "contact",
    keywords: ["contact", "support", "help", "feedback", "email"],
    labelKey: "ContactUs",
    paletteGroup: "help",
    showInPalette: true,
  },
];

const COMMANDS_BY_ID = new Map(COMMAND_CATALOG.map((command) => [command.id, command]));

function getCommand(id: CommandId): CommandCatalogEntry {
  const command = COMMANDS_BY_ID.get(id);
  if (!command) {
    throw new Error(`Unknown command ${id}`);
  }
  return command;
}

function commandHotkey(id: CommandId): string | undefined {
  return getCommand(id).hotkey;
}

function findCommandCollisions(commands: readonly { hotkey?: string; id: string }[]): {
  duplicateHotkeys: string[];
  duplicateIds: string[];
} {
  const ids = new Set<string>();
  const hotkeys = new Set<string>();
  const duplicateIds: string[] = [];
  const duplicateHotkeys: string[] = [];
  for (const command of commands) {
    if (ids.has(command.id)) {
      duplicateIds.push(command.id);
    }
    ids.add(command.id);
    if (command.hotkey) {
      if (hotkeys.has(command.hotkey)) {
        duplicateHotkeys.push(command.hotkey);
      }
      hotkeys.add(command.hotkey);
    }
  }
  return { duplicateHotkeys, duplicateIds };
}

export { COMMAND_CATALOG, commandHotkey, findCommandCollisions, getCommand };
