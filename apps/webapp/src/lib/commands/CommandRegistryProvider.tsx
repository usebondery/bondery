"use client";

import { WEBSITE_ROUTES } from "@bondery/helpers/globals/paths";
import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import { openAddContactModal } from "@/app/(app)/app/(shell)/people/components/modals/openAddContactModal";
import { openBonderyExportModal } from "@/app/(app)/app/(shell)/settings/components/modals/openBonderyExportModal";
import { openBonderyImportModal } from "@/app/(app)/app/(shell)/settings/components/modals/openBonderyImportModal";
import { peopleSearchActions } from "@/components/shell/PeopleSearchSpotlight";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { COMMAND_CATALOG } from "./catalog";
import { getCommandPageContext } from "./context";
import { openKeyboardShortcutsModal } from "./openKeyboardShortcutsModal";
import type { PaletteCommandCatalogEntry, RunnableCommandId } from "./types";

type CommandRegistryValue = {
  run: (id: RunnableCommandId) => void;
};

const CommandRegistryContext = createContext<CommandRegistryValue | null>(null);

export function CommandRegistryProvider({ children }: { children: ReactNode }) {
  const { websiteUrl } = useWebappRuntimeConfig();

  const run = useCallback(
    (id: RunnableCommandId) => {
      const handlers: Record<RunnableCommandId, () => void> = {
        "add-person": () => {
          openAddContactModal();
        },
        contact: () => {
          window.open(`${websiteUrl}${WEBSITE_ROUTES.CONTACT}`, "_blank");
        },
        docs: () => {
          window.open(`${websiteUrl}${WEBSITE_ROUTES.DOCS}`, "_blank");
        },
        "export-data": () => {
          openBonderyExportModal({ entryPoint: "command_palette" });
        },
        "find-person": () => {
          peopleSearchActions.open();
        },
        "import-data": () => {
          openBonderyImportModal({ entryPoint: "command_palette" });
        },
        "keyboard-shortcuts": () => {
          openKeyboardShortcutsModal();
        },
        "log-interaction": () => {
          const context = getCommandPageContext().logInteraction;
          openNewActivityModal({
            contacts: context?.contacts ?? [],
            contactsHasMore: context?.contactsHasMore ?? false,
            initialParticipantIds: context?.initialParticipantIds,
          });
        },
      };
      handlers[id]();
    },
    [websiteUrl],
  );

  const value = useMemo(() => ({ run }), [run]);

  return (
    <CommandRegistryContext.Provider value={value}>{children}</CommandRegistryContext.Provider>
  );
}

export function useRunCommand(): (id: RunnableCommandId) => void {
  const value = useContext(CommandRegistryContext);
  if (!value) {
    throw new Error("useRunCommand must be used inside CommandRegistryProvider");
  }
  return value.run;
}

export function usePaletteCommands(): PaletteCommandCatalogEntry[] {
  return COMMAND_CATALOG.filter(
    (command): command is PaletteCommandCatalogEntry => command.showInPalette,
  );
}
