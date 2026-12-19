import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import * as Schema from "effect/Schema";
import {
  type ComponentProps,
  type KeyboardEvent,
  lazy,
  type PointerEvent,
  Suspense,
  useEffect,
  useRef,
} from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useClientSettings } from "../../hooks/useSettings";
import { useRightPanelStore } from "../../rightPanelStore";
import type FilePreviewPanelComponent from "../files/FilePreviewPanel";
import { Button } from "../ui/button";
import {
  closeFilePane,
  mountFilePane,
  selectFilePaneFile,
  useFilePaneStore,
} from "./filePaneStore";

export const FILE_PANE_FRACTION_KEY = "h3:file-pane:fraction";
const DEFAULT_FRACTION = 0.5;
const MIN_FRACTION = 0.2;
const MAX_FRACTION = 0.8;
const KEYBOARD_STEP = 0.05;

const clampFraction = (fraction: number) =>
  Number.isFinite(fraction)
    ? Math.min(MAX_FRACTION, Math.max(MIN_FRACTION, fraction))
    : DEFAULT_FRACTION;
// The chat below grows by 1, so this share of the grow gives the pane `fraction` of both.
const flexGrowFor = (fraction: number) => fraction / (1 - fraction);

const FilePreviewPanel = lazy(() => import("../files/FilePreviewPanel"));

type ViewerProps = ComponentProps<typeof FilePreviewPanelComponent>;

interface FilePaneProps {
  readonly threadRef: ScopedThreadRef;
  readonly projectId: ViewerProps["projectId"];
  readonly projectName: string | null;
  readonly workspaceRoot: string | undefined;
  readonly composerDraftTarget: ViewerProps["composerDraftTarget"];
  readonly keybindings: ViewerProps["keybindings"];
  readonly availableEditors: ViewerProps["availableEditors"];
  readonly pendingSurfaceIds: ReadonlySet<string>;
  readonly onPendingChange: ViewerProps["onPendingChange"];
  readonly onAttachFile: ViewerProps["onAttachFile"];
  readonly workspaceMutationId: string | null;
}

/** The area above the chat that shows the thread's open Workspace file, wrapping Upstream's viewer. */
export function FilePane(props: FilePaneProps) {
  const { threadRef } = props;
  const gt = useGT();
  const enabled = useClientSettings((settings) => settings.explorerLayoutEnabled);
  const file = useFilePaneStore((state) => selectFilePaneFile(state.byThreadKey, threadRef));
  const [storedFraction, setStoredFraction] = useLocalStorage(
    FILE_PANE_FRACTION_KEY,
    DEFAULT_FRACTION,
    Schema.Number,
  );
  const fraction = clampFraction(storedFraction);
  const paneRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{
    readonly pointerId: number;
    readonly startY: number;
    readonly startFraction: number;
    readonly totalHeight: number;
    fraction: number;
  } | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers this thread's File Pane with the right panel's openFile switch while it is shown
  useEffect(() => (enabled ? mountFilePane(threadRef) : undefined), [enabled, threadRef]);

  if (!enabled || file === null || props.projectName === null || !props.workspaceRoot) return null;
  const openFile = (relativePath: string) =>
    useRightPanelStore.getState().openFile(threadRef, relativePath);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    const pane = paneRef.current;
    const chat = pane?.nextElementSibling;
    if (event.button !== 0 || !pane || !(chat instanceof HTMLElement)) return;
    const totalHeight = pane.offsetHeight + chat.offsetHeight;
    if (totalHeight <= 0) return;
    // Preventing the default also skips the focus a press would give, so the arrow keys follow it.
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
  // Moves write the pane's style directly; React only sees the size once the drag ends.
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !paneRef.current) return;
    drag.fraction = clampFraction(
      drag.startFraction + (event.clientY - drag.startY) / drag.totalHeight,
    );
    paneRef.current.style.flexGrow = String(flexGrowFor(drag.fraction));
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
      ref={paneRef}
      aria-label={gt`File Pane`}
      data-h3-file-pane
      className="relative flex min-h-0 min-w-0 flex-1 basis-0 overflow-hidden border-b border-border"
      style={{ flexGrow: flexGrowFor(fraction) }}
    >
      <Suspense fallback={null}>
        <FilePreviewPanel
          key={`${threadRef.environmentId}:${props.workspaceRoot}`}
          environmentId={threadRef.environmentId}
          cwd={props.workspaceRoot}
          projectName={props.projectName}
          projectId={props.projectId}
          threadRef={threadRef}
          composerDraftTarget={props.composerDraftTarget}
          keybindings={props.keybindings}
          availableEditors={props.availableEditors}
          openInShortcutEnabled
          relativePath={file.relativePath}
          revealLine={file.revealLine}
          revealRequestId={file.revealRequestId}
          onOpenFile={openFile}
          onAttachFile={props.onAttachFile}
          onNavigateFolder={openFile}
          folderTrail={undefined}
          onPendingChange={props.onPendingChange}
          selectedFilePending={props.pendingSurfaceIds.has(`file:${file.relativePath}`)}
          workspaceMutationId={props.workspaceMutationId}
        />
      </Suspense>
      {/* Sits beside the viewer's own header row, which already names the file. */}
      <div className="flex h-10 shrink-0 items-center border-b border-border/60 pe-2">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={gt`Close file`}
          onClick={() => closeFilePane(threadRef)}
        >
          <XIcon />
        </Button>
      </div>
      <div
        role="separator"
        aria-label={gt`Resize File Pane`}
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
    </section>
  );
}
