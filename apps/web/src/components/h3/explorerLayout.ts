import * as Schema from "effect/Schema";

import { useLocalStorage, writeLocalStorageValue } from "../../hooks/useLocalStorage";

export const EXPLORER_COLLAPSED_KEY = "h3:explorer:collapsed";
export const EXPLORER_FRACTION_KEY = "h3:explorer:fraction";

/** Whether the Explorer is collapsed to its header on this device. */
export function useExplorerCollapsed() {
  const [collapsed, setCollapsed] = useLocalStorage(EXPLORER_COLLAPSED_KEY, false, Schema.Boolean);
  return [collapsed, setCollapsed] as const;
}

export function toggleExplorerCollapsed() {
  writeLocalStorageValue(EXPLORER_COLLAPSED_KEY, (collapsed) => !collapsed, false, Schema.Boolean);
}
