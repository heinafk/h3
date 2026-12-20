import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { useClosedViewStore } from "../../closedViewStore";
import { getClientSettings } from "../../hooks/useSettings";
import { resolveStorage } from "../../lib/storage";

export interface FilePaneFile {
  readonly relativePath: string;
  readonly revealLine: number | null;
  readonly revealRequestId: number;
}

interface FilePaneStoreState {
  readonly byThreadKey: Readonly<Record<string, FilePaneFile>>;
}

export const useFilePaneStore = create<FilePaneStoreState>()(
  persist(() => ({ byThreadKey: {} }), {
    name: "h3:file-pane:v1",
    version: 1,
    storage: createJSONStorage(() =>
      resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
    ),
  }),
);

export function selectFilePaneFile(
  byThreadKey: FilePaneStoreState["byThreadKey"],
  ref: ScopedThreadRef,
): FilePaneFile | null {
  return byThreadKey[scopedThreadKey(ref)] ?? null;
}

// Chat views in this window that can show a File Pane. With none (e.g. no chat route), opens stay
// in the right panel.
let mountedFilePanes = 0;
let lastRevealRequestId = 0;

export function mountFilePane(): () => void {
  mountedFilePanes += 1;
  let mounted = true;
  return () => {
    if (!mounted) return;
    mounted = false;
    mountedFilePanes -= 1;
  };
}

/**
 * The H3 side of the right panel's `openFile` switch. `hostRef` is the thread whose panel would
 * show the file; its File Pane shows it whenever that thread is displayed. Returns false when the
 * right panel should open it instead.
 */
export function openInFilePane(hostRef: ScopedThreadRef, requestedPath: string, line?: number) {
  if (
    requestedPath === "." ||
    mountedFilePanes === 0 ||
    !getClientSettings().explorerLayoutEnabled
  ) {
    return false;
  }
  const key = scopedThreadKey(hostRef);
  // Workspace entry paths use '/', including on Windows.
  const relativePath = /^[A-Za-z]:\/+$/.test(requestedPath)
    ? requestedPath
    : requestedPath.replace(/\/+$/, "") || requestedPath;
  const revealLine =
    line === undefined || !Number.isFinite(line) ? null : Math.max(1, Math.trunc(line));
  const file = { relativePath, revealLine, revealRequestId: ++lastRevealRequestId };
  useFilePaneStore.setState((state) => ({
    byThreadKey: { ...state.byThreadKey, [key]: file },
  }));
  return true;
}

export function closeFilePane(ref: ScopedThreadRef): void {
  const key = scopedThreadKey(ref);
  const file = useFilePaneStore.getState().byThreadKey[key];
  if (!file) return;
  useFilePaneStore.setState((state) => {
    const { [key]: _closed, ...rest } = state.byThreadKey;
    return { byThreadKey: rest };
  });
  // Reopen-closed-view replays this through `openFile`, which lands back in the File Pane.
  useClosedViewStore.getState().remember({
    kind: "panel-tab",
    threadRef: ref,
    surface: {
      id: `file:${file.relativePath}`,
      kind: "file",
      relativePath: file.relativePath,
      revealLine: null,
      revealRequestId: 0,
    },
  });
}
