import type { ContactSelectable } from "@bondery/schemas";
import type { PrefixedKeys } from "@bondery/translations";
import type { Icon } from "@tabler/icons-react";

export type CommandId =
  | "add-person"
  | "log-interaction"
  | "find-person"
  | "command-palette"
  | "dictate"
  | "keyboard-shortcuts"
  | "export-data"
  | "import-data"
  | "docs"
  | "contact";

export type CommandPaletteGroup = "actions" | "help";

/** Where the key is bound. Spotlight and the chat composer keep their own handlers. */
export type CommandHotkeyOwner = "shell" | "spotlight" | "composer";

export type CommandLabelKey = PrefixedKeys<"CommandPalette">;

export type CommandCatalogEntry = {
  descriptionKey: CommandLabelKey;
  hotkey?: string;
  hotkeyOwner?: CommandHotkeyOwner;
  icon: Icon;
  id: CommandId;
  keywords: readonly string[];
  labelKey: CommandLabelKey;
  paletteGroup: CommandPaletteGroup;
  showInPalette: boolean;
};

export type LogInteractionCommandContext = {
  contacts?: ContactSelectable[];
  contactsHasMore?: boolean;
  initialParticipantIds?: string[];
};

export type CommandPageContext = {
  logInteraction?: LogInteractionCommandContext;
};
