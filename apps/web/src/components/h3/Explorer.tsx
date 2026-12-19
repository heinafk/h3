import {
  scopeProjectRef,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import { lazy, Suspense, useDeferredValue, useState } from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import { useClientSettings } from "../../hooks/useSettings";
import { useShownThreadRouteTarget } from "../../hooks/useShownThreadRouteTarget";
import { rightPanelHostRef, useRightPanelStore } from "../../rightPanelStore";
import { useProject, useQuietThreadShell, useThreadStatus } from "../../state/entities";
import type { ThreadRouteTarget } from "../../threadRoutes";
import { cn } from "../../lib/utils";
import { useExplorerToggleCommand } from "./explorerCommands";
import { EXPLORER_FRACTION_KEY, useExplorerCollapsed } from "./explorerLayout";
import { selectFilePaneFile, useFilePaneStore } from "./filePaneStore";
import { SplitDivider, useSplitPane } from "./SplitDivider";
import { useWorkspaceMutationIds } from "./workspaceMutationIds";

const FileBrowserPanel = lazy(() => import("../files/FileBrowserPanel"));

/** The sidebar's file tree of the shown thread's Workspace, wrapping Upstream's tree. */
export function Explorer() {
  const enabled = useClientSettings((settings) => settings.explorerLayoutEnabled);
  const gt = useGT();
  const target = useShownThreadRouteTarget().shownTarget;
  // A thread switch renders the thread first; the tree follows in a later, interruptible render.
  const deferredTarget = useDeferredValue(target);
  const [collapsed, setCollapsed] = useExplorerCollapsed();
  useExplorerToggleCommand(enabled);
  const { paneRef, flexGrow, dividerProps } = useSplitPane<HTMLElement>({
    storageKey: EXPLORER_FRACTION_KEY,
    defaultFraction: 0.4,
    // Keeps both the Explorer and the thread list below it usable.
    minFraction: 0.15,
    maxFraction: 0.7,
  });
  if (!enabled) return null;

  return (
    <section
      ref={paneRef}
      aria-label={gt`Explorer`}
      data-h3-explorer
      className={cn(
        "relative flex flex-col overflow-hidden border-b border-border",
        collapsed ? "min-h-0 shrink-0" : "min-h-24 flex-1 basis-0",
      )}
      style={collapsed ? undefined : { flexGrow: flexGrow }}
    >
      <div className="flex h-8 shrink-0 items-center px-2">
        <button
          type="button"
          aria-expanded={!collapsed}
          className="flex min-w-0 items-center gap-1 rounded-sm px-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => setCollapsed(!collapsed)}
        >
          <ChevronDownIcon
            aria-hidden
            className={cn("size-3.5 shrink-0 transition-transform", collapsed && "-rotate-90")}
          />
          <span className="truncate">{gt`Explorer`}</span>
        </button>
      </div>
      {collapsed ? null : (
        <>
          <div className="flex min-h-0 flex-1 flex-col">
            {deferredTarget === null ? null : <ExplorerWorkspace target={deferredTarget} />}
          </div>
          <SplitDivider aria-label={gt`Resize Explorer`} {...dividerProps} />
        </>
      )}
    </section>
  );
}

function ExplorerWorkspace({ target }: { readonly target: ThreadRouteTarget }) {
  const serverRef = target.kind === "server" ? target.threadRef : null;
  const shell = useQuietThreadShell(serverRef);
  const draft = useComposerDraftStore((store) =>
    target.kind === "draft" ? store.getDraftSession(target.draftId) : null,
  );
  const source = shell ?? draft;
  const threadRef =
    serverRef ?? (draft ? scopeThreadRef(draft.environmentId, draft.threadId) : null);
  const project = useProject(
    source ? scopeProjectRef(source.environmentId, source.projectId) : null,
  );
  const cwd = source?.worktreePath ?? project?.workspaceRoot ?? null;
  const mutationId = useExplorerMutationId(serverRef, shell, cwd);
  const file = useFilePaneStore((state) =>
    threadRef === null ? null : selectFilePaneFile(state.byThreadKey, rightPanelHostRef(threadRef)),
  );
  if (threadRef === null || project === null || cwd === null) return null;
  return (
    <Suspense fallback={null}>
      <FileBrowserPanel
        key={`${threadRef.environmentId}:${cwd}`}
        environmentId={threadRef.environmentId}
        cwd={cwd}
        projectName={project.title}
        selectedPath={file?.relativePath ?? null}
        selectedPathRevealId={file?.revealRequestId ?? 0}
        onOpenFile={(relativePath) =>
          useRightPanelStore.getState().openFile(threadRef, relativePath)
        }
        workspaceMutationId={mutationId}
      />
    </Suspense>
  );
}

interface RefreshGate {
  readonly workspaceKey: string | null;
  readonly threadKey: string | null;
  /** The thread's mutation id when it was shown; `undefined` until its history loads. */
  readonly baseline: string | null | undefined;
  /** What the tree refreshes on; null for a fresh mount, which lists anyway. */
  readonly forwarded: string | null;
}

/**
 * The tree's workspace-mutation id. Mutation ids are per thread, so a switch between threads
 * sharing a Workspace must not read as a change: only an id that moves while the same thread
 * stays shown is forwarded.
 */
function advanceRefreshGate(
  gate: RefreshGate | null,
  input: {
    readonly workspaceKey: string | null;
    readonly threadKey: string | null;
    readonly loaded: boolean;
    readonly mutationId: string | null;
  },
): RefreshGate {
  const baseline = input.loaded ? input.mutationId : undefined;
  if (gate === null || gate.workspaceKey !== input.workspaceKey) {
    return {
      workspaceKey: input.workspaceKey,
      threadKey: input.threadKey,
      baseline,
      forwarded: null,
    };
  }
  if (gate.threadKey !== input.threadKey) return { ...gate, threadKey: input.threadKey, baseline };
  if (!input.loaded || gate.baseline === input.mutationId) return gate;
  if (gate.baseline === undefined) return { ...gate, baseline: input.mutationId };
  return { ...gate, baseline: input.mutationId, forwarded: input.mutationId };
}

function useExplorerMutationId(
  ref: ScopedThreadRef | null,
  shell: ReturnType<typeof useQuietThreadShell>,
  cwd: string | null,
): string | null {
  // Undefined until the thread's chat view publishes it.
  const published = useWorkspaceMutationIds((state) =>
    ref === null ? null : state.byThreadKey[scopedThreadKey(ref)],
  );
  const status = useThreadStatus(ref);
  const input = {
    workspaceKey: ref === null || cwd === null ? null : `${ref.environmentId}:${cwd}`,
    threadKey: ref === null ? null : scopedThreadKey(ref),
    // A running thread can change files before its history arrives, so its first id counts.
    loaded:
      ref === null ||
      (published !== undefined &&
        (status === "live" || status === "deleted" || threadRuntimeIsActive(shell?.runtime))),
    mutationId: published ?? null,
  };
  // Derived from the previous render's gate, the way Upstream's useWorkspaceRevision is.
  const [gate, setGate] = useState(() => advanceRefreshGate(null, input));
  const next = advanceRefreshGate(gate, input);
  if (next !== gate) setGate(next);
  return next.forwarded;
}
