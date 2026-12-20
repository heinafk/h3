import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { type ComponentProps, lazy, Suspense, useEffect } from "react";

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
import "./explorerLayout.css";
import { SplitDivider, useSplitPane } from "./SplitDivider";
import { publishWorkspaceMutationId } from "./workspaceMutationIds";

export const FILE_PANE_FRACTION_KEY = "h3:file-pane:fraction";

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
  const { paneRef, flexGrow, dividerProps } = useSplitPane<HTMLElement>({
    storageKey: FILE_PANE_FRACTION_KEY,
    defaultFraction: 0.5,
    minFraction: 0.2,
    maxFraction: 0.8,
  });
  const canShow = props.projectName !== null && !!props.workspaceRoot;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the right panel's openFile switch a File Pane can show opens
  useEffect(() => (canShow ? mountFilePane() : undefined), [canShow]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- shares the id ChatView derives with the sidebar's Explorer
  useEffect(
    () => publishWorkspaceMutationId(threadRef, props.workspaceMutationId),
    [threadRef, props.workspaceMutationId],
  );

  if (!enabled || file === null || props.projectName === null || !props.workspaceRoot) return null;
  const openFile = (relativePath: string) =>
    useRightPanelStore.getState().openFile(threadRef, relativePath);

  return (
    <section
      ref={paneRef}
      aria-label={gt`File Pane`}
      data-h3-file-pane
      className="relative flex min-h-0 min-w-0 flex-1 basis-0"
      style={{ flexGrow: flexGrow }}
    >
      <div data-h3-file-pane-viewer className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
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
            showFileTree={false}
          />
        </Suspense>
      </div>
      {/* Laid over the end of the viewer's header row, so the viewer and its scrollbar take the full width. */}
      <div className="absolute end-0 top-0 z-10 flex h-10 items-center pe-2">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={gt`Close file`}
          onClick={() => closeFilePane(threadRef)}
        >
          <XIcon />
        </Button>
      </div>
      <SplitDivider aria-label={gt`Resize File Pane`} {...dividerProps} />
    </section>
  );
}
