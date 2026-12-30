/** The command module is the public API for the shell, palette, and page buttons. */
export { CommandHotkeys } from "./CommandHotkeys";
export {
  CommandRegistryProvider,
  usePaletteCommands,
  useRunCommand,
} from "./CommandRegistryProvider";
export { CommandShortcutHint } from "./CommandShortcutHint";
export { COMMAND_CATALOG, commandHotkey, getCommand } from "./catalog";
export { getCommandPageContext, useProvideCommandContext } from "./context";
export { openKeyboardShortcutsModal } from "./openKeyboardShortcutsModal";
export type { CommandId, CommandPageContext, RunnableCommandId } from "./types";
