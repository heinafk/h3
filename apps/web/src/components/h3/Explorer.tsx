import {
  scopeProjectRef,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/shell";
import { deriveWorkspaceMutationId } from "@t3tools/client-runtime/state/threads";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import * as Schema from "effect/Schema";
import {
  type KeyboardEvent,
  lazy,
  type PointerEvent,
  Suspense,
  useDeferredValue,
  useRef,
  useState,
} from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useClientSettings } from "../../hooks/useSettings";
import { useShownThreadRouteTarget } from "../../hooks/useShownThreadRouteTarget";
import { rightPanelHostRef, useRightPanelStore } from "../../rightPanelStore";
import {
  useProject,
  useQuietThreadShell,
  useQuietThreadVisibleTurnItems,
  useThreadCheckpointSummaries,
  useThreadStatus,
} from "../../state/entities";
import type { ThreadRouteTarget } from "../../threadRoutes";
import { cn } from "../../lib/utils";
import { useExplorerToggleCommand } from "./explorerCommands";
import { EXPLORER_FRACTION_KEY, useExplorerCollapsed } from "./explorerLayout";
import { selectFilePaneFile, useFilePaneStore } from "./filePaneStore";

const FileBrowserPanel = lazy(() => import("../files/FileBrowserPanel"));

const DEFAULT_FRACTION = 0.4;
// Bounds the Explorer's share of the space it splits with the thread list, so both stay usable.
const MIN_FRACTION = 0.15;
const MAX_FRACTION = 0.7;
const KEYBOARD_STEP = 0.05;

const clampFraction = (fraction: number) =>
  Number.isFinite(fraction)
    ? Math.min(MAX_FRACTION, Math.max(MIN_FRACTION, fraction))
    : DEFAULT_FRACTION;
// The thread list below grows by 1, so this share of the grow gives the Explorer `fraction` of both.
const flexGrowFor = (fraction: number) => fraction / (1 - fraction);

/** The sidebar's file tree of the shown thread's Workspace, wrapping Upstream's tree. */
export function Explorer() {
  const enabled = useClientSettings((settings) => settings.explorerLayoutEnabled);
  const gt = useGT();
  const target = useShownThreadRouteTarget().shownTarget;
  // A thread switch renders the thread first; the tree follows in a later, interruptible render.
  const deferredTarget = useDeferredValue(target);
  const [collapsed, setCollapsed] = useExplorerCollapsed();
  useExplorerToggleCommand(enabled);
  const [storedFraction, setStoredFraction] = useLocalStorage(
    EXPLORER_FRACTION_KEY,
    DEFAULT_FRACTION,
    Schema.Number,
  );
  const fraction = clampFraction(storedFraction);
  const sectionRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{
    readonly pointerId: number;
    readonly startY: number;
    readonly startFraction: number;
    readonly totalHeight: number;
    fraction: number;
  } | null>(null);
  if (!enabled) return null;

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    const section = sectionRef.current;
    // The thread list's scroll area is the flexible sibling that gives up the height.
    const list = section?.parentElement?.querySelector(
      ":scope > * > [data-slot=scroll-area-viewport]",
    )?.parentElement;
    if (event.button !== 0 || !section || !list) return;
    const totalHeight = section.offsetHeight + list.offsetHeight;
    if (totalHeight <= 0) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startFraction: fraction,
      totalHeight,
      fraction,
    };
  };
  // Moves write the section's style directly, so neither it nor the thread list re-renders mid-drag.
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !sectionRef.current) return;
    drag.fraction = clampFraction(
      drag.startFraction + (event.clientY - drag.startY) / drag.totalHeight,
    );
    sectionRef.current.style.flexGrow = String(flexGrowFor(drag.fraction));
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setStoredFraction(drag.fraction);
  };
  const resizeWithKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = {
      ArrowUp: fraction - KEYBOARD_STEP,
      ArrowDown: fraction + KEYBOARD_STEP,
      Home: MIN_FRACTION,
      End: MAX_FRACTION,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    setStoredFraction(clampFraction(next));
  };

  return (
    <section
      ref={sectionRef}
      aria-label={gt`Explorer`}
      data-h3-explorer
      className={cn(
        "relative flex flex-col overflow-hidden border-b border-border",
        collapsed ? "min-h-0 shrink-0" : "min-h-24 flex-1 basis-0",
      )}
      style={collapsed ? undefined : { flexGrow: flexGrowFor(fraction) }}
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
          <div
            role="separator"
            aria-label={gt`Resize Explorer`}
            aria-orientation="horizontal"
            aria-valuenow={Math.round(fraction * 100)}
            aria-valuemin={MIN_FRACTION * 100}
            aria-valuemax={MAX_FRACTION * 100}
            tabIndex={0}
            className="group absolute inset-x-0 bottom-0 z-40 h-1 cursor-row-resize touch-none select-none any-pointer-coarse:h-2"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={resizeWithKeyboard}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-transparent transition-colors duration-150 group-hover:bg-border group-focus-visible:bg-primary/60 group-active:bg-primary/60"
            />
          </div>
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
  const items = useQuietThreadVisibleTurnItems(ref);
  const checkpoints = useThreadCheckpointSummaries(ref);
  const status = useThreadStatus(ref);
  const input = {
    workspaceKey: ref === null || cwd === null ? null : `${ref.environmentId}:${cwd}`,
    threadKey: ref === null ? null : scopedThreadKey(ref),
    // A running thread can change files before its history arrives, so its first id counts.
    loaded:
      ref === null ||
      status === "live" ||
      status === "deleted" ||
      threadRuntimeIsActive(shell?.runtime),
    mutationId: deriveWorkspaceMutationId(items, checkpoints.at(-1)?.completedAt ?? null),
  };
  const [gate, setGate] = useState(() => advanceRefreshGate(null, input));
  const next = advanceRefreshGate(gate, input);
  if (next !== gate) setGate(next);
  return next.forwarded;
}
