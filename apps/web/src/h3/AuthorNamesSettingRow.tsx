// H3 Author Names: the Settings → Appearance toggle. Saved per device, like the theme.
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { useGT } from "gt-react";

import { SettingResetButton, SettingsRow } from "../components/settings/settingsLayout";
import { useSearchableSetting } from "../components/settings/settingsSearch";
import { Switch } from "../components/ui/switch";
import { updateClientSettings, useClientSettings } from "../hooks/useSettings";

export function AuthorNamesSettingRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const enabled = useClientSettings((settings) => settings.authorNamesEnabled);
  return (
    <SettingsRow
      {...searchableSetting("author-names")}
      description={gt`Show who wrote each message in the chat.`}
      resetAction={
        enabled === DEFAULT_CLIENT_SETTINGS.authorNamesEnabled ? null : (
          <SettingResetButton
            ariaLabel={gt`Reset author names to default`}
            onClick={() =>
              updateClientSettings({
                authorNamesEnabled: DEFAULT_CLIENT_SETTINGS.authorNamesEnabled,
              })
            }
          />
        )
      }
      control={
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => updateClientSettings({ authorNamesEnabled: checked })}
          aria-label={gt`Author names`}
        />
      }
    />
  );
}
