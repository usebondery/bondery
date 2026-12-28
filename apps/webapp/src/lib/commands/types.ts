import type { ContactSelectable } from "@bondery/schemas";
import type { PrefixedKeys } from "@bondery/translations";
import type { Icon } from "@tabler/icons-react";

type CommandId =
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

/** Commands the shell `run()` function can execute. Spotlight and the composer keep their own handlers. */
type RunnableCommandId = Exclude<CommandId, "command-palette" | "dictate">;

type CommandPaletteGroup = "actions" | "help";

/** Where the key is bound. Spotlight and the chat composer keep their own handlers. */
type CommandHotkeyOwner = "shell" | "spotlight" | "composer";

type CommandPaletteLabelKey = PrefixedKeys<"CommandPalette">;

type CommandCatalogBase = {
  hotkey?: string;
  hotkeyOwner?: CommandHotkeyOwner;
  icon: Icon;
  paletteGroup: CommandPaletteGroup;
};

type PaletteCommandCatalogEntry = CommandCatalogBase & {
  descriptionKey: CommandPaletteLabelKey;
  id: RunnableCommandId;
  keywords: readonly string[];
  labelKey: CommandPaletteLabelKey;
  showInPalette: true;
};

type ShortcutOnlyCommandCatalogEntry = CommandCatalogBase &
  (
    | {
        hotkey: string;
        hotkeyOwner: "spotlight";
        id: "command-palette";
        labelKey: "CommandPalette";
        showInPalette: false;
      }
    | {
        chatLabelKey: "dictateStart";
        hotkey: string;
        hotkeyOwner: "composer";
        id: "dictate";
        showInPalette: false;
      }
  );

type CommandCatalogEntry = PaletteCommandCatalogEntry | ShortcutOnlyCommandCatalogEntry;

type LogInteractionCommandContext = {
  contacts?: ContactSelectable[];
  contactsHasMore?: boolean;
  initialParticipantIds?: string[];
};

type CommandPageContext = {
  logInteraction?: LogInteractionCommandContext;
};

export type {
  CommandCatalogEntry,
  CommandHotkeyOwner,
  CommandId,
  CommandPageContext,
  CommandPaletteGroup,
  LogInteractionCommandContext,
  PaletteCommandCatalogEntry,
  RunnableCommandId,
  ShortcutOnlyCommandCatalogEntry,
};
