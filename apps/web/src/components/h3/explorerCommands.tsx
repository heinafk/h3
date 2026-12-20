import { useGT } from "gt-react";
import { FolderTreeIcon } from "lucide-react";
import { useEffect } from "react";

import { useClientSettings } from "../../hooks/useSettings";
import { registerCommands } from "../../shortcuts/dispatcher";
import { type CommandPaletteActionItem, ITEM_ICON_CLASS } from "../CommandPalette.logic";
import { toggleExplorerCollapsed } from "./explorerLayout";

/** Handles the assignable `explorer.toggle` keybinding while the Explorer is on. */
export function useExplorerToggleCommand(enabled: boolean) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the keybinding handler with the shortcut dispatcher
  useEffect(() => {
    if (!enabled) return;
    return registerCommands({
      "explorer.toggle": (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        toggleExplorerCollapsed();
      },
    });
  }, [enabled]);
}

/** The command palette's Toggle Explorer action, offered only while the Explorer is on. */
export function useExplorerPaletteItems(): ReadonlyArray<CommandPaletteActionItem> {
  const enabled = useClientSettings((settings) => settings.explorerLayoutEnabled);
  const gt = useGT();
  if (!enabled) return [];
  return [
    {
      kind: "action",
      value: "action:h3-toggle-explorer",
      title: gt`Toggle Explorer`,
      searchTerms: ["explorer", "files", "file tree", "collapse", "expand", "sidebar"],
      icon: <FolderTreeIcon className={ITEM_ICON_CLASS} />,
      shortcutCommand: "explorer.toggle",
      run: async () => toggleExplorerCollapsed(),
    },
  ];
}
