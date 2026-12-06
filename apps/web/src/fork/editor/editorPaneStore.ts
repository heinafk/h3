import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { resolveStorage, type StateStorage } from "../../lib/storage";

const EDITOR_PANE_STORAGE_KEY = "h3:editor-pane:v1";
/** Threads remembered at most; the least recently opened are forgotten first. */
export const EDITOR_PANE_MAX_THREADS = 200;

interface EditorPaneState {
  /** Thread key → the one file its Editor Pane shows. */
  readonly openFileByThreadKey: Readonly<Record<string, string>>;
  /** Bumped on every open so the File Tree reveals the file even when it is already selected. */
  readonly revealId: number;
  readonly open: (threadKey: string, relativePath: string) => void;
  readonly close: (threadKey: string) => void;
}

export function createEditorPaneStore(storage: StateStorage) {
  return create<EditorPaneState>()(
    persist(
      (set) => ({
        openFileByThreadKey: {},
        revealId: 0,
        open: (threadKey, relativePath) =>
          set((state) => {
            // Re-inserting moves the thread to the end, so the oldest entries are first to drop.
            const { [threadKey]: _previous, ...rest } = state.openFileByThreadKey;
            const entries = [...Object.entries(rest), [threadKey, relativePath] as const];
            return {
              openFileByThreadKey: Object.fromEntries(entries.slice(-EDITOR_PANE_MAX_THREADS)),
              revealId: state.revealId + 1,
            };
          }),
        close: (threadKey) =>
          set((state) => {
            if (!(threadKey in state.openFileByThreadKey)) return state;
            const { [threadKey]: _closed, ...rest } = state.openFileByThreadKey;
            return { openFileByThreadKey: rest };
          }),
      }),
      {
        name: EDITOR_PANE_STORAGE_KEY,
        version: 1,
        storage: createJSONStorage(() => storage),
        partialize: (state) => ({ openFileByThreadKey: state.openFileByThreadKey }),
      },
    ),
  );
}

export const useEditorPaneStore = createEditorPaneStore(
  resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
);
