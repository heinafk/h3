import { useGT } from "gt-react";

import { SettingsRow } from "../settings/settingsLayout";
import { useSearchableSetting } from "../settings/settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "../settings/useScopedSettings";
import { Switch } from "../ui/switch";

export function ExplorerLayoutSettingsRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  return (
    <SettingsRow
      {...searchableSetting("explorer-layout")}
      devicePreference
      description={gt`Show the Explorer, a file tree of the thread's Workspace, at the top of the sidebar, and open Workspace files in a pane above the chat instead of the right panel.`}
      control={
        <Switch
          checked={settings.explorerLayoutEnabled}
          onCheckedChange={(checked) => updateSettings({ explorerLayoutEnabled: Boolean(checked) })}
          aria-label={gt`Explorer and File Pane`}
        />
      }
    />
  );
}
