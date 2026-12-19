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
      description={gt`Open Workspace files in a pane above the chat instead of the right panel.`}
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
