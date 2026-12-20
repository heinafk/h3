import * as Schema from "effect/Schema";

import { useLocalStorage, writeLocalStorageValue } from "../../hooks/useLocalStorage";

export const EXPLORER_COLLAPSED_KEY = "h3:explorer:collapsed";
export const EXPLORER_FRACTION_KEY = "h3:explorer:fraction";

/** Whether the Explorer is collapsed (hidden) on this device. */
export function useExplorerCollapsed() {
  return useLocalStorage(EXPLORER_COLLAPSED_KEY, false, Schema.Boolean)[0];
}

export function toggleExplorerCollapsed() {
  writeLocalStorageValue(EXPLORER_COLLAPSED_KEY, (collapsed) => !collapsed, false, Schema.Boolean);
}
