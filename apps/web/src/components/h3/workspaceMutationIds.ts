import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";

interface WorkspaceMutationIdsState {
  readonly byThreadKey: Readonly<Record<string, string | null>>;
}

/** The workspace-mutation id of each thread a chat view shows, as that chat view derives it. */
export const useWorkspaceMutationIds = create<WorkspaceMutationIdsState>()(() => ({
  byThreadKey: {},
}));

export function publishWorkspaceMutationId(
  ref: ScopedThreadRef,
  mutationId: string | null,
): () => void {
  const key = scopedThreadKey(ref);
  useWorkspaceMutationIds.setState((state) => ({
    byThreadKey: { ...state.byThreadKey, [key]: mutationId },
  }));
  return () =>
    useWorkspaceMutationIds.setState((state) => {
      const { [key]: _unpublished, ...rest } = state.byThreadKey;
      return { byThreadKey: rest };
    });
}
